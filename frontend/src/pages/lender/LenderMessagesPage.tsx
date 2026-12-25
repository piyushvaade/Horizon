import { ROUTES } from '../../config/routes';
import { MessagesPageView } from '../../components/lending/MessagesPageView';

export function LenderMessagesPage() {
  return (
    <MessagesPageView
      role="lender"
      applicationsRoute={ROUTES.LENDER.APPLICATIONS}
    />
  );
}
