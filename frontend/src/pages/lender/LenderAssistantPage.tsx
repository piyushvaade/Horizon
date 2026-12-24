import { useEffect } from 'react';
import { ChatAssistant } from '../../components/chat/ChatAssistant';
import { PROJECT_CONTEXT } from '../../config/routes';

const LENDER_SUGGESTED_QUESTIONS = [
  'Is the business revenue stable?',
  'How dependent is it on its top three customers?',
  'How much existing debt does it have?',
  'What is the customer payment risk?',
  'Can it afford another INR 45 lakh loan?',
  'What additional information should I request?',
] as const;

export function LenderAssistantPage() {
  useEffect(() => {
    document.title = `Underwriting AI Assistant · Lender Portal | ${PROJECT_CONTEXT.platformName}`;
  }, []);

  return (
    <ChatAssistant
      key="lender"
      role="lender"
      title="Underwriting AI Assistant"
      description="Query authorized financial disclosures for Shree Ganesh Polymers. Restricted categories remain blocked until approved by Mr. Kulkarni."
      suggestedQuestions={LENDER_SUGGESTED_QUESTIONS}
      emptyTitle="Start an underwriting Q&A session"
      emptyDescription="Choose an underwriting prompt above or ask a custom question. Answers strictly reflect active owner sharing permissions."
    />
  );
}
