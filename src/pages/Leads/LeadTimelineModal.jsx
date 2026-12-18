import { Modal, Button } from "../../components/ui";
import EntityTaskTimeline from "../../components/tasks/EntityTaskTimeline";

/** Task timeline for one lead (leads have no detail page, so it opens as a modal). */
export default function LeadTimelineModal({ isOpen, onClose, lead }) {
  if (!lead) return null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Tasks · ${lead.customerName}`}
      size="xl"
      footer={
        <Button variant="outline" onClick={onClose}>
          Close
        </Button>
      }
    >
      <EntityTaskTimeline leadId={lead.id} entityName={lead.customerName} />
    </Modal>
  );
}
