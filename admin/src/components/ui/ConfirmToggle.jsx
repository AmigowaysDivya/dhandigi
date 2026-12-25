import Swal from "sweetalert2";

export const confirmToggle = async ({
  title,
  text,
  confirmText = "Yes",
}) => {
  const result = await Swal.fire({
    title,
    text,
    icon: "warning",
    showCancelButton: true,
    confirmButtonText: confirmText,
    cancelButtonText: "Cancel",
    confirmButtonColor: "#4F46E5",
    cancelButtonColor: "#dc2626",
  });

  return result.isConfirmed;
};



export const confirmUnsavedChanges = async ({
  title = "Unsaved changes",
  text = "You have changes that haven't been saved yet. Save them before leaving?",
} = {}) => {
  const result = await Swal.fire({
    title,
    text,
    icon: "warning",
    showDenyButton: true,
    showCancelButton: true,
    confirmButtonText: "Save",
    denyButtonText: "Discard",
    cancelButtonText: "Stay here",
    confirmButtonColor: "#4F46E5",
    denyButtonColor: "#dc2626",
    cancelButtonColor: "#6b7280",
    reverseButtons: true,
  });

  if (result.isConfirmed) return "save";
  if (result.isDenied) return "discard";
  return "cancel";
};

// Lightweight toast (reuses SweetAlert2, no extra dependency)
export const showToast = ({ icon = "success", title, timer = 2500 }) => {
  Swal.fire({
    toast: true,
    position: "top-end",
    icon,
    title,
    showConfirmButton: false,
    timer,
    timerProgressBar: true,
  });
};