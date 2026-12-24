import type { UserRole } from '../config/routes';

export interface DemoAccountDescriptor {
  role: UserRole;
  label: string;
  email: string;
  password: string;
}

interface MockCredentialRecord {
  email: string;
  password: string;
  role: UserRole;
  user_id: number;
  business_id: number;
  display_name: string;
}

const DEMO_ACCOUNTS_INTERNAL: readonly MockCredentialRecord[] = [
  {
    email: 'owner@horizon.example',
    password: 'HorizonOwnerDemo!',
    role: 'owner',
    user_id: 1,
    business_id: 1,
    display_name: 'Mr. Kulkarni',
  },
  {
    email: 'lender@horizon.example',
    password: 'HorizonLenderDemo!',
    role: 'lender',
    user_id: 2,
    business_id: 1,
    display_name: 'Ms. Iyer',
  },
];

export function listMockDemoAccounts(): readonly DemoAccountDescriptor[] {
  return DEMO_ACCOUNTS_INTERNAL.map((item) => ({
    role: item.role,
    label: item.role === 'owner' ? 'Demo Owner Account' : 'Demo Lender Account',
    email: item.email,
    password: item.password,
  }));
}

export function validateMockDemoCredentials(
  email: string,
  password: string,
): Omit<MockCredentialRecord, 'password'> | null {
  const normalized = email.trim().toLowerCase();
  const matched = DEMO_ACCOUNTS_INTERNAL.find(
    (account) => account.email === normalized && account.password === password,
  );
  if (!matched) return null;
  return {
    email: matched.email,
    role: matched.role,
    user_id: matched.user_id,
    business_id: matched.business_id,
    display_name: matched.display_name,
  };
}
