// Standalone file — does NOT touch your existing Postgres handleSubmit.
// Just builds the payload in the shape this endpoint expects and posts it.
// No validation here (by request) — assumes `form` already has clean data.

const BILLING_CUSTOMER_URL =
  "https://dhanbill.dhandigigold.com/api/?url=create-customer";
const DEFAULT_COMPANY_ID =
  import.meta.env.VITE_BILLING_COMPANY_ID || "6abdfadaed31cad3105d1ba5";
// --------------------------------------------------------
// Build the JSON payload matching the billing schema

export function buildBillingCustomerPayload(
  form,
  { isEdit, customerId, customerCode } = {},
) {
  return {
    ...(isEdit && customerId ? { id: customerId } : {}),

    // --- Mapped from the ACTUAL Postgres-form field names ---
    customerName: form.fullName?.trim() || "", // was form.customerName (didn't exist)
    printName: form.printName || "", // no source field yet — see note below
    countryCode: form.phoneCode ? `+${form.phoneCode}` : "+91", // was form.countryCode

    doorNo: form.doorNo || "", // no source field yet — see note below
    streetName: form.address || "", // was form.streetName; form only has one free-text `address`
    city: form.city || "",
    district: form.district || "",
    stateName: form.state || "", // was form.stateName

    customerSegments: form.customerSegments || "Admin-panel", // no source field yet — see note below

    mobileNumber: (form.phoneNumber || "").replace(/\D/g, ""), // was form.mobileNumber
    alternateNumber: form.alternateNumber || "", // no source field yet — see note below
    whatsappNumber: (form.whatsappNumber || "").replace(/\D/g, ""),
    email: form.email?.trim() || "",

    dateOfBirth: form.birthday || null, // was form.dateOfBirth; actual field is `birthday`
    customerType: form.customerType || "", // no source field yet — see note below
    tcsOrTds: form.tcsOrTds || "", // no source field yet — see note below
    contactPersonName: form.contactPersonName || "", // no source field yet — see note below

    aadharNumber: form.aadharNumber || "",
    panNumber: form.panNumber || "",

    gstRegisteredType: form.gstRegisteredType || "", // no source field yet — see note below
    gstNumber: form.billGstinNumber || "", // was form.gstNumber; actual field is billGstinNumber

    professionType: form.occupation || "", // was form.professionType; closest existing field is `occupation`

    referrer: form.referrer || "", // no source field yet — see note below
    referredByCustomer: form.referredByCustomer || null,
    referredByEmployee: form.referredByEmployee || null,

    bankName: form.bankName || "",
    bankAccountNumber: form.bankAccountNumber || "",
    reEnterAccountNumber: form.confirmBankAccountNumber || "", // was form.reEnterAccountNumber
    bankBranchName: form.bankBranch || "", // was form.bankBranchName
    ifscCode: form.bankIfscCode || "", // was form.ifscCode
    accountHolderName: form.bankAcountHolderName || "", // was form.accountHolderName

    status: form.status ?? "1",
    companyId: form.companyId || DEFAULT_COMPANY_ID,
    // Reuse the SAME code Postgres already generated for this customer
    // (e.g. "Amigo00011"), passed in explicitly — no more hardcoding.
    customerCode: customerCode || form.customerCode || "",

    isMobileNumberDuplicateAllowed: Boolean(
      form.isMobileNumberDuplicateAllowed,
    ),
    customerCard: Boolean(form.customerCard),

    ParentGroup: form.ParentGroup || "", // no source field yet — see note below
    branchId: form.branchId || "",
  };
}

// --------------------------------------------------------
// Submit to billing customer endpoint (no validation, no token)
// --------------------------------------------------------
// NOTE: the backend route uses multer's `upload.fields([...])`, which only
// parses `multipart/form-data`. Sending JSON means req.body arrives empty
// on the server, so we build FormData here instead — do NOT set
// Content-Type manually, the browser sets the multipart boundary for you.
export async function submitBillingCustomer(
  form,
  { isEdit, customerId, customerCode } = {},
) {
  const payload = buildBillingCustomerPayload(form, {
    isEdit,
    customerId,
    customerCode,
  });

  const formData = new FormData();

  Object.entries(payload).forEach(([key, value]) => {
    if (value === null || value === undefined) return;
    formData.append(key, typeof value === "boolean" ? String(value) : value);
  });

  // Files the backend expects under these exact field names
  if (form.profileImage instanceof File) {
    formData.append("ProfileImage", form.profileImage);
  }

  if (Array.isArray(form.customerImages)) {
    form.customerImages.forEach((file) => {
      if (file instanceof File) {
        formData.append("customerImages", file);
      }
    });
  }

  const response = await fetch(BILLING_CUSTOMER_URL, {
    method: "POST",
    body: formData, // no Content-Type header — browser sets the multipart boundary
  });

  const result = await response.json();

  return { response, result, payload };
}
