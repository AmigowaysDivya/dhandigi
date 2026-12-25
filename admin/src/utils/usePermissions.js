
export const usePermissions = (moduleName) => {
  const user = JSON.parse(localStorage.getItem("user") || "{}");
  const permissions = user?.permissions?.[moduleName] || {};

  return {
    canView:    permissions.view    === 1,
    canAdd:     permissions.add     === 1,
    canEdit:    permissions.edit    === 1,
    canDelete:  permissions.delete  === 1,
    canExcel:   permissions.excelDownload  === 1,
    canPdf:     permissions.pdfDownload    === 1,
    canPrint:   permissions.printDownload  === 1,
    isAdmin:    user?.user_type === "admin", // admin sees everything
  };
};