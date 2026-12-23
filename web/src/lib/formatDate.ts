// Zero-padded dd/mm/yyyy so list dates align across screens.
export const formatDate = (value: string | number | Date) =>
  new Date(value).toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" });
