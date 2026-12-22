import { ClipboardList, RadioTower } from "lucide-react";

import { Modal, Button } from "../../components/ui";
import Tabs from "../../components/ui/Tabs";
import EntityTaskTimeline from "../../components/tasks/EntityTaskTimeline";
import TrafficTestsPanel from "../../components/traffic/TrafficTestsPanel";

/**
 * Everything attached to one lead - its tasks / follow-ups and its test
 * traffic. (Leads have no detail page, so this opens as a modal.)
 */
export default function LeadTimelineModal({ isOpen, onClose, lead }) {
  if (!lead) return null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={lead.customerName}
      size="xl"
      footer={
        <Button variant="outline" onClick={onClose}>
          Close
        </Button>
      }
    >
      <Tabs
        tabs={[
          {
            id: "tasks",
            label: "Tasks",
            icon: ClipboardList,
            content: (
              <div className="mt-4">
                <EntityTaskTimeline leadId={lead.id} entityName={lead.customerName} />
              </div>
            ),
          },
          {
            id: "traffic",
            label: "Test traffic",
            icon: RadioTower,
            content: (
              <div className="mt-4">
                <TrafficTestsPanel leadId={lead.id} />
              </div>
            ),
          },
        ]}
      />
    </Modal>
  );
}
