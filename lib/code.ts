// Test confirmation code. Replace this module with an SMS provider later.
const TEST_CODE = "0000";

// The phone and the promise are unused by the test code but required by a real provider
export async function verifyCode(_phone: string, code: string): Promise<boolean> {
  return code.trim() === TEST_CODE;
}
