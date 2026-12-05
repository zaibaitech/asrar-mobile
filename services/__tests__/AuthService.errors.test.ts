/**
 * AuthService error classification: network vs server vs auth errors.
 * Uses fake responses only (no real credentials or network).
 */

jest.mock('expo-auth-session', () => ({}));
jest.mock('expo-crypto', () => ({}));
jest.mock('expo-web-browser', () => ({ maybeCompleteAuthSession: jest.fn() }));
jest.mock('expo-secure-store', () => ({
  setItemAsync: jest.fn().mockResolvedValue(undefined),
  getItemAsync: jest.fn().mockResolvedValue(null),
  deleteItemAsync: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('@react-native-async-storage/async-storage', () => ({
  setItem: jest.fn().mockResolvedValue(undefined),
  getItem: jest.fn().mockResolvedValue(null),
  removeItem: jest.fn().mockResolvedValue(undefined),
}));

process.env.EXPO_PUBLIC_SUPABASE_URL = 'https://example.supabase.test';
process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY = 'anon-test-key';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { signUp, signIn } = require('../AuthService');

const creds = { email: 'user@example.test', password: 'secret-pass-1' };

function fakeResponse(status: number, body: string) {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => body,
  };
}

describe('AuthService error classification', () => {
  const realFetch = global.fetch;

  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
    global.fetch = realFetch;
  });

  async function run(p: Promise<any>): Promise<any> {
    // Let the retry delay timer elapse
    for (let i = 0; i < 10; i++) {
      await Promise.resolve();
      jest.advanceTimersByTime(1000);
    }
    return p;
  }

  it('fetch rejected twice -> NETWORK_ERROR, retried exactly once', async () => {
    const fetchMock = jest.fn().mockRejectedValue(new TypeError('Network request failed'));
    global.fetch = fetchMock as any;
    const result = await run(signUp(creds));
    expect(result.error?.code).toBe('NETWORK_ERROR');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('network failure then success -> uses the retry', async () => {
    const fetchMock = jest
      .fn()
      .mockRejectedValueOnce(new TypeError('Network request failed'))
      .mockResolvedValueOnce(
        fakeResponse(200, JSON.stringify({
          user: { id: 'u1', email: creds.email },
          access_token: 'a',
          refresh_token: 'r',
          expires_in: 3600,
        }))
      );
    global.fetch = fetchMock as any;
    const result = await run(signUp(creds));
    expect(result.error).toBeNull();
    expect(result.session?.userId).toBe('u1');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('non-JSON HTML body -> SERVER_ERROR (not network), no retry', async () => {
    const fetchMock = jest.fn().mockResolvedValue(fakeResponse(502, '<html>Bad gateway</html>'));
    global.fetch = fetchMock as any;
    const result = await run(signUp(creds));
    expect(result.error?.code).toBe('SERVER_ERROR');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('200 with non-JSON body -> SERVER_ERROR', async () => {
    global.fetch = jest.fn().mockResolvedValue(fakeResponse(200, '')) as any;
    const result = await run(signIn(creds));
    expect(result.error?.code).toBe('SERVER_ERROR');
  });

  it('Supabase JSON error code is passed through, no retry', async () => {
    const fetchMock = jest.fn().mockResolvedValue(
      fakeResponse(400, JSON.stringify({ error_code: 'invalid_credentials', msg: 'Invalid login credentials' }))
    );
    global.fetch = fetchMock as any;
    const result = await run(signIn(creds));
    expect(result.error?.code).toBe('invalid_credentials');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('email_exists on sign-up -> EMAIL_EXISTS', async () => {
    global.fetch = jest.fn().mockResolvedValue(
      fakeResponse(422, JSON.stringify({ error_code: 'email_exists', msg: 'User already registered' }))
    ) as any;
    const result = await run(signUp(creds));
    expect(result.error?.code).toBe('EMAIL_EXISTS');
  });

  it('429 without code -> over_request_rate_limit', async () => {
    global.fetch = jest.fn().mockResolvedValue(fakeResponse(429, JSON.stringify({ message: 'slow down' }))) as any;
    const result = await run(signIn(creds));
    expect(result.error?.code).toBe('over_request_rate_limit');
  });

  it('request that never resolves -> TIMEOUT after 15 s', async () => {
    const fetchMock = jest.fn().mockImplementation(
      (_url: string, init: any) =>
        new Promise((_resolve, reject) => {
          init.signal.addEventListener('abort', () => reject(new Error('Aborted')));
        })
    );
    global.fetch = fetchMock as any;
    const p = signIn(creds);
    for (let i = 0; i < 40; i++) {
      await Promise.resolve();
      jest.advanceTimersByTime(1000);
    }
    const result = await p;
    expect(result.error?.code).toBe('TIMEOUT');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
