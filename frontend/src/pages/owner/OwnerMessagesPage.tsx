import { ROUTES } from '../../config/routes';
import { MessagesPageView } from '../../components/lending/MessagesPageView';

export function OwnerMessagesPage() {
  return (
    <MessagesPageView
      role="owner"
      applicationsRoute={ROUTES.OWNER.APPLICATIONS}
    />
  );
}
