"use client";

import type { Employee } from "../../../db/types";
import { ConfirmDialog } from "../../../shared/components/ConfirmDialog";
import { useUiStore } from "../../../stores/uiStore";
import { archiveEmployee } from "../services/employeeService";

type DeleteEmployeeDialogProps = {
  open: boolean;
  employee: Employee | null;
  onClose: () => void;
};

export function DeleteEmployeeDialog({ open, employee, onClose }: DeleteEmployeeDialogProps) {
  const notify = useUiStore((state) => state.notify);

  const handleConfirm = async () => {
    if (!employee) throw new Error("This employee no longer exists.");
    await archiveEmployee(employee.id);
    notify(`${employee.name} archived and removed from order teams.`, "success");
  };

  return (
    <ConfirmDialog
      open={open}
      title="Archive employee"
      description={
        employee
          ? `This hides ${employee.name} from assignments. Their name stays on past order history.`
          : "This employee no longer exists."
      }
      confirmLabel="Archive employee"
      onConfirm={handleConfirm}
      onClose={onClose}
    />
  );
}
