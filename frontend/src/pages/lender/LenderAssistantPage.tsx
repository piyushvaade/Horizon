import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { ChatAssistant } from '../../components/chat/ChatAssistant';
import { PROJECT_CONTEXT } from '../../config/routes';

export function LenderAssistantPage() {
  const { t } = useTranslation();

  useEffect(() => {
    document.title = `Underwriting AI Assistant · Lender Portal | ${PROJECT_CONTEXT.platformName}`;
  }, []);

  const suggestedQuestions = [
    t('assistantPrompts.lenderQ1'),
    t('assistantPrompts.lenderQ2'),
    t('assistantPrompts.lenderQ3'),
    t('assistantPrompts.lenderQ4'),
    t('assistantPrompts.lenderQ5'),
    t('assistantPrompts.lenderQ6'),
  ];

  return (
    <ChatAssistant
      key="lender"
      role="lender"
      title={t('pages.lenderAssistant.title')}
      description={t('pages.lenderAssistant.subtitle')}
      suggestedQuestions={suggestedQuestions}
      emptyTitle={t('assistantPrompts.lenderEmptyTitle')}
      emptyDescription={t('assistantPrompts.lenderEmptyDesc')}
    />
  );
}
