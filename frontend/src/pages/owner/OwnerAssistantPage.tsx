import { useEffect } from 'react';
import { ChatAssistant } from '../../components/chat/ChatAssistant';
import { PROJECT_CONTEXT } from '../../config/routes';

const OWNER_SUGGESTED_QUESTIONS = [
  'Who owes me money?',
  'Who should I call first for pending payments?',
  'Why did sales decline in June and July?',
  'Can I afford a INR 45 lakh loan?',
  'How much existing debt do I have?',
] as const;

export function OwnerAssistantPage() {
  useEffect(() => {
    document.title = `Owner AI Assistant · Owner Portal | ${PROJECT_CONTEXT.platformName}`;
  }, []);

  return (
    <ChatAssistant
      key="owner"
      role="owner"
      title="Owner Financial AI Assistant"
      description="Ask questions about Shree Ganesh Polymers' receivables, revenue dips, cash balances, existing loans, and the proposed INR 45,00,000 machine loan."
      suggestedQuestions={OWNER_SUGGESTED_QUESTIONS}
      emptyTitle="Ask about your business financials"
      emptyDescription="Select a suggested question above or type your own query below to inspect backend-verified Tally figures and citations."
    />
  );
}
