"use client";

import type { Employee, User } from "../../../db/types";
import { ConfirmDialog } from "../../../shared/components/ConfirmDialog";
import { useUiStore } from "../../../stores/uiStore";
import { archiveEmployee } from "../services/employeeService";

type DeleteEmployeeDialogProps = {
  open: boolean;
  employee: Employee | null;
  linkedUser?: User | null;
  onClose: () => void;
};

export function DeleteEmployeeDialog({
  open,
  employee,
  linkedUser,
  onClose,
}: DeleteEmployeeDialogProps) {
  const notify = useUiStore((state) => state.notify);

  const handleConfirm = async () => {
    if (!employee) throw new Error("This employee no longer exists.");
    const linked = linkedUser?.employeeId === employee.id ? linkedUser : null;
    await archiveEmployee(employee.id);
    notify(
      linked
        ? `${employee.name} archived. @${linked.username} was unlinked and deactivated.`
        : `${employee.name} archived and removed from order teams.`,
      "success",
    );
  };

  return (
    <ConfirmDialog
      open={open}
      title="Archive employee"
      description={
        employee
          ? linkedUser
            ? `This hides ${employee.name} from assignments. Linked user @${linkedUser.username} will be unlinked and deactivated. Their name stays on past order history.`
            : `This hides ${employee.name} from assignments. Their name stays on past order history.`
          : "This employee no longer exists."
      }
      confirmLabel="Archive employee"
      onConfirm={handleConfirm}
      onClose={onClose}
    />
  );
}
