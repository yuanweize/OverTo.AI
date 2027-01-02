import {describe,it,expect,vi,afterEach} from 'vitest';
import {networkInterfaces} from 'node:os';
vi.mock('node:os', () => ({ networkInterfaces: vi.fn() }));
afterEach(() => { vi.unstubAllEnvs(); vi.mocked(networkInterfaces).mockReset(); });
import {defaultProviderSettings,isAllowedProviderBaseUrl,validateProviderSettings} from '@/ai/providers-config';
const valid={enabled:true,model:'synthetic-model',allowedModels:['synthetic-model'],timeoutMs:1000,maxCompletionTokens:900};
describe('provider configuration limits',()=>{
  it('accepts bounded configuration with an explicitly allowed model',()=>expect(validateProviderSettings(valid)).toEqual({...valid,providerName:defaultProviderSettings().providerName,baseUrl:defaultProviderSettings().baseUrl}));
  it('rejects unregistered endpoints and credentials embedded in URLs',()=>{
    expect(isAllowedProviderBaseUrl('https://unregistered.example/v1')).toBe(false);
    expect(()=>validateProviderSettings({...valid,baseUrl:'https://key@api.example/v1'})).toThrow('INVALID_PROVIDER_CONFIG');
  });
  it.each([{model:'other'},{timeoutMs:45001},{timeoutMs:0},{maxCompletionTokens:2001},{allowedModels:[]},{allowedModels:['model\nsecret']},{apiKey:'should-not-be-stored'},{enabled:'true'}])('rejects invalid or secret-bearing settings %j',changes=>expect(()=>validateProviderSettings({...valid,...changes})).toThrow('INVALID_PROVIDER_CONFIG'));
});

describe('local HTTP provider isolation', () => {
  it('accepts registered loopback without interface enumeration when local-only', () => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('AI_LOCAL_ONLY', 'true');
    vi.stubEnv('OPENAI_BASE_URL', 'http://127.0.0.1:57871/v1');
    vi.mocked(networkInterfaces).mockImplementation(() => { throw Error('enumeration unavailable'); });
    expect(isAllowedProviderBaseUrl('http://127.0.0.1:57871/v1')).toBe(true);
    expect(networkInterfaces).not.toHaveBeenCalled();
  });
  it('fails closed for registered non-loopback HTTP endpoints when interface enumeration fails', () => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('AI_LOCAL_ONLY', 'true');
    vi.stubEnv('OPENAI_BASE_URL', 'http://192.0.2.1:57871/v1');
    vi.mocked(networkInterfaces).mockImplementation(() => { throw Error('enumeration unavailable'); });
    expect(isAllowedProviderBaseUrl('http://192.0.2.1:57871/v1')).toBe(false);
  });
  it('rejects local HTTP in production and when local-only is disabled', () => {
    vi.stubEnv('OPENAI_BASE_URL', 'http://127.0.0.1:57871/v1');
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('AI_LOCAL_ONLY', 'true');
    expect(isAllowedProviderBaseUrl('http://127.0.0.1:57871/v1')).toBe(false);
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('AI_LOCAL_ONLY', 'false');
    expect(isAllowedProviderBaseUrl('http://127.0.0.1:57871/v1')).toBe(false);
    expect(networkInterfaces).not.toHaveBeenCalled();
  });
});
