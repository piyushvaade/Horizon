import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { ChatAssistant } from '../../components/chat/ChatAssistant';
import { PROJECT_CONTEXT } from '../../config/routes';

export function OwnerAssistantPage() {
  const { t } = useTranslation();

  useEffect(() => {
    document.title = `Owner AI Assistant · Owner Portal | ${PROJECT_CONTEXT.platformName}`;
  }, []);

  const suggestedQuestions = [
    t('assistantPrompts.ownerQ1'),
    t('assistantPrompts.ownerQ2'),
    t('assistantPrompts.ownerQ3'),
    t('assistantPrompts.ownerQ4'),
    t('assistantPrompts.ownerQ5'),
  ];

  return (
    <ChatAssistant
      key="owner"
      role="owner"
      title={t('pages.ownerAssistant.title')}
      description={t('pages.ownerAssistant.subtitle')}
      suggestedQuestions={suggestedQuestions}
      emptyTitle={t('assistantPrompts.ownerEmptyTitle')}
      emptyDescription={t('assistantPrompts.ownerEmptyDesc')}
    />
  );
}
