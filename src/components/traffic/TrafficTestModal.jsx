import { useState } from "react";
import { Trash2 } from "lucide-react";

import { Modal, Button, Input, Select, Textarea, Badge } from "../ui";
import DateSelector from "../ui/DateSelector";
import ConfirmDialog from "../ConfirmDialog";

import { trafficTestsApi } from "../../api/Traffictestsapi";
import {
  TRAFFIC_TYPE_OPTIONS,
  TRAFFIC_RESULT_OPTIONS,
  calcRate,
  formatRate,
  rateVariant,
} from "./trafficData";
import { toDateInputValue } from "../../utils/formateDate";
import { useToast } from "../../context/toastContext";

function buildForm(test) {
  return {
    destination: test?.destination || "",
    trafficType: test?.trafficType || "OTP",
    smsSent: test ? String(test.smsSent) : "",
    smsDelivered: test ? String(test.smsDelivered) : "",
    testDate: test ? toDateInputValue(test.testDate) : toDateInputValue(new Date()),
    result: test?.result || "In Progress",
    notes: test?.notes || "",
  };
}

/**
 * Add / edit one test-traffic batch for an account or lead.
 * Mount it fresh per open (give it a `key`) so the form starts from `test`.
 *
 * owner: { accountId } | { leadId } - what the test belongs to (create only)
 * canDelete: show the delete button (creator or leadership)
 */
export default function TrafficTestModal({ isOpen, onClose, test = null, owner, canDelete = false, onSaved }) {
  const toast = useToast();
  const isEdit = Boolean(test);

  const [form, setForm] = useState(() => buildForm(test));
  const [errors, setErrors] = useState({});
  const [isSaving, setIsSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  function update(field, value) {
    setForm((previous) => ({ ...previous, [field]: value }));
    setErrors((previous) => ({ ...previous, [field]: undefined }));
  }

  const rate = calcRate(form.smsSent, form.smsDelivered);

  function validate() {
    const next = {};
    const sent = Number(form.smsSent || 0);
    const delivered = Number(form.smsDelivered || 0);

    if (!form.destination.trim()) next.destination = "Enter the country / route tested.";
    if (!Number.isInteger(sent) || sent < 0) next.smsSent = "Enter a whole number.";
    if (!Number.isInteger(delivered) || delivered < 0) next.smsDelivered = "Enter a whole number.";
    else if (delivered > sent) next.smsDelivered = "Can't be more than SMS sent.";

    setErrors(next);
    return Object.keys(next).length === 0;
  }

  async function handleSave() {
    if (!validate()) return;

    const payload = {
      destination: form.destination,
      trafficType: form.trafficType,
      smsSent: Number(form.smsSent || 0),
      smsDelivered: Number(form.smsDelivered || 0),
      testDate: form.testDate || undefined,
      result: form.result,
      notes: form.notes,
    };

    setIsSaving(true);
    try {
      if (isEdit) await trafficTestsApi.update(test.id, payload);
      else await trafficTestsApi.create({ ...owner, ...payload });

      toast.success(isEdit ? "Test updated." : "Test added.");
      onSaved?.();
      onClose();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Could not save the test.");
    } finally {
      setIsSaving(false);
    }
  }

  async function handleDelete() {
    try {
      await trafficTestsApi.remove(test.id);
      toast.success("Test deleted.");
      setConfirmDelete(false);
      onSaved?.();
      onClose();
    } catch (err) {
      setConfirmDelete(false);
      toast.error(err?.response?.data?.message || "Could not delete the test.");
    }
  }

  return (
    <>
      <Modal
        isOpen={isOpen}
        onClose={onClose}
        title={isEdit ? "Edit Traffic Test" : "Add Traffic Test"}
        size="lg"
        footer={
          <div className="flex w-full flex-wrap items-center justify-between gap-2">
            <div>
              {isEdit && canDelete && (
                <Button
                  variant="ghost"
                  leftIcon={<Trash2 size={15} className="text-danger-500" />}
                  onClick={() => setConfirmDelete(true)}
                >
                  Delete
                </Button>
              )}
            </div>

            <div className="flex gap-2">
              <Button variant="outline" onClick={onClose} disabled={isSaving}>
                Cancel
              </Button>
              <Button onClick={handleSave} disabled={isSaving}>
                {isSaving ? "Saving..." : isEdit ? "Save" : "Add Test"}
              </Button>
            </div>
          </div>
        }
      >
        <div className="flex flex-col gap-4">
          <Input
            label="Destination / Route"
            required
            value={form.destination}
            error={errors.destination}
            placeholder="e.g. Germany - Vodafone"
            onChange={(e) => update("destination", e.target.value)}
          />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Select
              label="Traffic Type"
              options={TRAFFIC_TYPE_OPTIONS}
              value={form.trafficType}
              onChange={(e) => update("trafficType", e.target.value)}
            />

            <div>
              <label className="mb-1.5 block text-sm font-medium text-ink">Test Date</label>
              <DateSelector mode="single" value={form.testDate} onChange={(date) => update("testDate", date)} />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Input
              label="SMS Sent"
              type="number"
              min="0"
              value={form.smsSent}
              error={errors.smsSent}
              onChange={(e) => update("smsSent", e.target.value)}
            />

            <Input
              label="SMS Delivered"
              type="number"
              min="0"
              value={form.smsDelivered}
              error={errors.smsDelivered}
              onChange={(e) => update("smsDelivered", e.target.value)}
            />

            <div>
              <p className="mb-1.5 text-sm font-medium text-ink">Delivery Rate</p>
              <div className="flex h-10 items-center">
                <Badge variant={rateVariant(rate)}>{formatRate(rate)}</Badge>
              </div>
            </div>
          </div>

          <Select
            label="Result"
            options={TRAFFIC_RESULT_OPTIONS}
            value={form.result}
            onChange={(e) => update("result", e.target.value)}
          />

          <Textarea
            label="Notes"
            rows={3}
            placeholder="Sender ID used, latency, filtering issues, customer feedback..."
            value={form.notes}
            onChange={(e) => update("notes", e.target.value)}
          />
        </div>
      </Modal>

      <ConfirmDialog
        isOpen={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        onConfirm={handleDelete}
        variant="danger"
        title="Delete this test?"
        message="This traffic test will be permanently removed."
        confirmLabel="Delete"
      />
    </>
  );
}
