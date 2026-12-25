import Swal from "sweetalert2";

export const showSuccess = (title, text = "") => {
  return Swal.fire({
    icon: "success",
    title,
    text,
    confirmButtonColor: "#4F46E5",
    timer: 2000,
    showConfirmButton: false,
  });
};

export const showError = (title, text = "") => {
  return Swal.fire({
    icon: "error",
    title,
    text,
    confirmButtonColor: "#DC2626",
  });
};

export const showWarning = (title, text = "") => {
  return Swal.fire({
    icon: "warning",
    title,
    text,
    confirmButtonColor: "#F59E0B",
  });
};

export const showInfo = (title, text = "") => {
  return Swal.fire({
    icon: "info",
    title,
    text,
    confirmButtonColor: "#2563EB",
  });
};

export const confirmDelete = async (
  title = "Delete Chit Plan?",
  text = "This action cannot be undone."
) => {
  return await Swal.fire({
    icon: "warning",
    title,
    text,
    showCancelButton: true,
    confirmButtonText: "Delete",
    cancelButtonText: "Cancel",
    confirmButtonColor: "#DC2626",
    cancelButtonColor: "#6B7280",
    reverseButtons: true,
  });
};