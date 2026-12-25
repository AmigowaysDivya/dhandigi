import { useEffect, useState, useRef, useMemo } from "react";
import {
  Loader2,
  User,
  MapPin,
  ShieldCheck,
  Landmark,
  Users,
  Receipt,
  Settings,
  Upload,
  Image as ImageIcon,
  Trash2,
  RefreshCw,
} from "lucide-react";
import { toast } from "sonner";
import { useNavigate, useParams } from "react-router-dom";

import { GetbaseUrl_Url } from "../../api/Urls";
import { submitBillingCustomer } from "./Billingcustomersubmit";
import SearchableSelect from "../../components/ui/SearchableSelect";

const EMPTY_FORM = {
  fullName: "",
  lastName: "",
  userName: "",
  email: "",
  language: "en",
  phoneCode: "91",
  phoneNumber: "",
  whatsappNumber: "",
  status: "1",
  isVerified: "1",
  group: "customer",
  aboutUs: "",
  salespersonId: null,
  profilePicture: "",
  birthday: "",
  anniversary: "",
  about: "",
  age: "",
  gender: "",
  occupation: "",
  annualIncome: "",
  sourceOfIncome: "",
  monthlyIncome: "",
  companyName: "",
  workExperience: "",
  profileUpdated: "",
  emergencyContactName: "",
  emergencyContactRelation: "",
  emergencyContactPhone: "",
  emergencyContactEmail: "",
  emergencyContactAddress: "",
  additionalDocuments: "",
  address: "",
  locality: "",
  city: "",
  district: "",
  division: "",
  area: "",
  landmark: "",
  state: "",
  country: "India",
  postalCode: "",
  addressUpdated: "",
  aadharNumber: "",
  panNumber: "",
  aadharNumberFrontPhoto: "",
  aadharNumberBackPhoto: "",
  panNumberFrontPhoto: "",
  panNumberBackPhoto: "",
  kycVerified: "",
  kycType: "",
  kycStatus: "",
  kycCompleted: "",
  kycVerifiedDate: "",
  kycUpdated: "",
  chequeNo: "",
  chequeLeaf: "",
  bankAcountHolderName: "",
  bankName: "",
  bankIfscCode: "",
  bankBranch: "",
  bankAccountNumber: "",
  confirmBankAccountNumber: "",
  bankUpiId: "",
  bankVerificationStatus: "",
  bankDocument: "",
  bankUpdated: "",
  nomineeName: "",
  nomineeGender: "",
  nomineeRelationship: "",
  nomineeDob: "",
  nomineeIdProofType: "",
  nomineeIdProofNumber: "",
  nomineeMobileNumber: "",
  nomineeEmail: "",
  nomineePhoto: "",
  nomineeAadharCardFront: "",
  nomineeAadharCardBack: "",
  nomineePanCardFront: "",
  nomineePanCardBack: "",
  nomineeBankAcountHolderName: "",
  nomineeBankName: "",
  nomineeBankIfscCode: "",
  nomineeBankAccountNumber: "",
  nomineeBankUpiId: "",
  nomineeBankBranch: "",
  nomineeAddress: "",
  nomineeArea: "",
  nomineeLocality: "",
  nomineeCity: "",
  nomineeLandmark: "",
  nomineeDistrict: "",
  nomineeDivision: "",
  nomineeState: "",
  nomineeCountry: "",
  nomineePostalCode: "",
  nomineeUpdated: "",
  billAddGst: "",
  billAddFullName: "",
  billAddCompanyName: "",
  billAddStreetAddress: "",
  billAddLocality: "",
  billAddCity: "",
  billAddDistrict: "",
  billAddDivision: "",
  billAddState: "",
  billAddCountry: "",
  billAddPostalCode: "",
  billGstinNumber: "",
  notifyGoldRateFlag: 1,
  notifyWhatsappPdfFlag: 1,
  notifyWhatsappFlag: 1,
  notifyWhatsappImageFlag: 1,
  notifyFlag: 1,
  userNotificationCount: 0,
  redeemByWeight: 0,
  redeemByCash: 0,
  redeemByShop: 0,
  redeemByProducts: 0,

  shippingAddresses: [],
};

const getHeaders = () => {
  const token = localStorage.getItem("token");

  return {
    "Content-Type": "application/json",
    ...(token
      ? {
          Authorization: `Bearer ${token}`,
        }
      : {}),
  };
};

function Field({ label, required = false, children, hint = "" }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label
        className="
				text-[12px]
				font-semibold
				text-gray-600
			"
      >
        {label}

        {required && <span className="ml-1 text-red-500">*</span>}
      </label>

      {children}

      {hint && (
        <p
          className="
					text-[11px]
					text-gray-400
				"
        >
          {hint}
        </p>
      )}
    </div>
  );
}

const inputClass = `
	h-10
	w-full
	rounded-lg
	border
	border-gray-300
	bg-white
	px-3
	text-sm
	text-gray-700
	outline-none
	transition
	focus:border-green-600
	focus:ring-1
	focus:ring-green-600
`;

const textareaClass = `
	min-h-[90px]
	w-full
	rounded-lg
	border
	border-gray-300
	bg-white
	px-3
	py-2.5
	text-sm
	text-gray-700
	outline-none
	transition
	focus:border-green-600
	focus:ring-1
	focus:ring-green-600
`;

const selectClass = `
	h-10
	w-full
	rounded-lg
	border
	border-gray-300
	bg-white
	px-3
	text-sm
	text-gray-700
	outline-none
	focus:border-green-600
	focus:ring-1
	focus:ring-green-600
`;

function Section({ icon, title, children }) {
  return (
    <div
      className="
			rounded-xl
			border
			border-gray-200
			bg-white
			shadow-sm
		"
    >
      <div
        className="
				flex
				items-center
				gap-2
				border-b
				border-gray-200
				bg-gray-50
				px-5
				py-3.5
			"
      >
        {icon}

        <h3
          className="
					text-sm
					font-bold
					text-gray-700
				"
        >
          {title}
        </h3>
      </div>

      <div
        className="
				grid
				grid-cols-1
				gap-4
				p-5
				md:grid-cols-4
			"
      >
        {children}
      </div>
    </div>
  );
}

function ImageUploadCard({
  label,
  value,
  onChange,
  onRemove,
  accept = "image/jpeg,image/png,image/jpg",
  hint = "JPG, PNG up to 5MB",
}) {
  const inputId = `upload-${label.toLowerCase().replace(/\s+/g, "-")}`;

  const [preview, setPreview] = useState("");

  useEffect(() => {
    if (!value) {
      setPreview("");
      return;
    }

    // Existing backend image URL/path
    if (typeof value === "string") {
      setPreview(value);
    }
  }, [value]);

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];

    if (!file) return;

    // ------------------------------------
    // VALIDATE FILE TYPE
    // ------------------------------------

    if (!file.type.startsWith("image/")) {
      toast.error("Please select an image file.");
      return;
    }

    // ------------------------------------
    // VALIDATE FILE SIZE
    // ------------------------------------

    if (file.size > 5 * 1024 * 1024) {
      toast.error("Image size should not exceed 5MB.");
      return;
    }

    // ------------------------------------
    // PREVIEW
    // ------------------------------------

    const objectUrl = URL.createObjectURL(file);

    setPreview(objectUrl);

    // Send File object to parent
    onChange(file);
  };

  const handleRemove = () => {
    setPreview("");

    if (onRemove) {
      onRemove();
    }
  };

  return (
    <div className="flex flex-col gap-2">
      {/* LABEL */}
      <label className="text-[12px] font-semibold text-gray-600">{label}</label>

      {!preview ? (
        /* ==========================================
					 EMPTY UPLOAD CARD
				========================================== */

        <label
          htmlFor={inputId}
          className="
						group
						relative
						flex
						min-h-[170px]
						cursor-pointer
						flex-col
						items-center
						justify-center
						rounded-xl
						border-2
						border-dashed
						border-gray-300
						bg-gray-50
						px-5
						py-6
						text-center
						transition-all
						duration-200
						hover:border-green-500
						hover:bg-green-50/50
						hover:shadow-sm
					"
        >
          <input
            id={inputId}
            type="file"
            accept={accept}
            onChange={handleFileChange}
            className="hidden"
          />

          {/* UPLOAD ICON */}

          <div
            className="
							mb-3
							flex
							h-12
							w-12
							items-center
							justify-center
							rounded-full
							bg-green-100
							text-green-700
							transition-transform
							duration-200
							group-hover:scale-110
						"
          >
            <Upload size={21} />
          </div>

          {/* TITLE */}

          <p
            className="
						text-sm
						font-semibold
						text-gray-700
						group-hover:text-green-700
					"
          >
            Upload {label}
          </p>

          {/* DESCRIPTION */}

          <p
            className="
						mt-1
						text-xs
						text-gray-400
					"
          >
            Click to browse or drag & drop
          </p>

          {/* HINT */}

          <div
            className="
						mt-3
						flex
						items-center
						gap-1.5
						rounded-full
						bg-white
						px-3
						py-1
						text-[10px]
						font-medium
						text-gray-400
						shadow-sm
					"
          >
            <ImageIcon size={12} />
            {hint}
          </div>
        </label>
      ) : (
        /* ==========================================
					 IMAGE PREVIEW CARD
				========================================== */

        <div
          className="
						relative
						overflow-hidden
						rounded-xl
						border
						border-gray-200
						bg-white
						shadow-sm
					"
        >
          {/* IMAGE */}

          <div className="relative h-[170px] w-full bg-gray-100">
            <img
              src={preview}
              alt={label}
              className="
								h-full
								w-full
								object-contain
								p-2
							"
              onError={() => {
                setPreview("");
                toast.error(`Unable to preview ${label}.`);
              }}
            />

            {/* TOP BADGE */}

            <div
              className="
								absolute
								left-3
								top-3
								rounded-full
								bg-green-600
								px-2.5
								py-1
								text-[10px]
								font-semibold
								text-white
								shadow
							"
            >
              Uploaded
            </div>
          </div>

          {/* FOOTER */}

          <div
            className="
						flex
						items-center
						justify-between
						border-t
						border-gray-100
						bg-white
						px-3
						py-2.5
					"
          >
            <div className="min-w-0">
              <p
                className="
								truncate
								text-xs
								font-semibold
								text-gray-700
							"
              >
                {label}
              </p>

              <p
                className="
								mt-0.5
								text-[10px]
								text-gray-400
							"
              >
                Image uploaded
              </p>
            </div>

            {/* ACTIONS */}

            <div
              className="
							ml-3
							flex
							shrink-0
							items-center
							gap-1.5
						"
            >
              {/* REPLACE */}

              <label
                htmlFor={inputId}
                title="Replace image"
                className="
									flex
									h-8
									w-8
									cursor-pointer
									items-center
									justify-center
									rounded-lg
									border
									border-gray-200
									bg-white
									text-gray-500
									transition
									hover:border-green-200
									hover:bg-green-50
									hover:text-green-700
								"
              >
                <RefreshCw size={14} />

                <input
                  id={inputId}
                  type="file"
                  accept={accept}
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>

              {/* REMOVE */}

              <button
                type="button"
                title="Remove image"
                onClick={handleRemove}
                className="
									flex
									h-8
									w-8
									items-center
									justify-center
									rounded-lg
									border
									border-red-100
									bg-red-50
									text-red-500
									transition
									hover:bg-red-100
									hover:text-red-600
								"
              >
                <Trash2 size={14} />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ============================================================
	 CUSTOMER MODAL
============================================================ */

const CustomerPage = () => {
  const navigate = useNavigate();
  const { id } = useParams();
  const isEdit = Boolean(id);
  const customerId = id;
  const [form, setForm] = useState(EMPTY_FORM);
  const [loading, setLoading] = useState(false);
  const [submitLoading, setSubmitLoading] = useState(false);
  const [activeSection, setActiveSection] = useState("basic");
  const [localityOptions, setLocalityOptions] = useState([]);
  const [nomineeLocalityOptions, setNomineeLocalityOptions] = useState([]);
  const [billingLocalityOptions, setBillingLocalityOptions] = useState([]);
  const [salesPersons, setSalesPersons] = useState([]);
  const [salesPersonLoading, setSalesPersonLoading] = useState(false);
  const salesPersonLoadedRef = useRef(false);

  console.log("Form: ", form);

  const fetchSalesperson = async () => {
    // Already loaded → don't call API again
    if (salesPersonLoadedRef.current || salesPersonLoading) {
      return;
    }

    setSalesPersonLoading(true);

    try {
      const response = await fetch(
        "https://dhanbill.dhandigigold.com/api/?url=kas-employee-lists",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({}),
        },
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result?.message || "Employee list API failed");
      }

      if (result?.success === false) {
        throw new Error(result?.message || "Employee list not found");
      }

      const employees = Array.isArray(result?.employees)
        ? result.employees
        : Array.isArray(result?.data)
          ? result.data
          : Array.isArray(result?.data?.employees)
            ? result.data.employees
            : Array.isArray(result)
              ? result
              : [];

      setSalesPersons(employees);

      salesPersonLoadedRef.current = true;
    } catch (error) {
      console.error("Employees list API error:", error);

      setSalesPersons([]);

      toast.error(error?.message || "Unable to fetch sales person list");
    } finally {
      setSalesPersonLoading(false);
    }
  };
  useEffect(() => {
    if (isEdit) {
      fetchSalesperson();
    }
  }, [isEdit]);

  const salesPersonOptions = useMemo(
    () =>
      salesPersons.map((person, index) => ({
        value: person.employeeId ?? person.id ?? index,
        label: person.employeeName ?? person.name ?? "Unknown",
      })),
    [salesPersons],
  );

  // ==========================================================
  // POSTAL CODE LOOKUP
  // ==========================================================

  const fetchAddressByPincode = async (pincode, preserveExisting = false) => {
    try {
      const response = await fetch(
        `https://api.postalpincode.in/pincode/${pincode}`,
      );

      const data = await response.json();

      if (data?.[0]?.Status !== "Success" || !data?.[0]?.PostOffice?.length) {
        setLocalityOptions([]);
        return;
      }

      const postOffices = data[0].PostOffice;

      setLocalityOptions(postOffices);

      if (!preserveExisting) {
        setForm((prev) => ({
          ...prev,
          locality: "",
          city: "",
          district: "",
          division: "",
          state: "",
          country: "India",
        }));
      }
    } catch (error) {
      console.error("Postal code lookup error:", error);
      setLocalityOptions([]);
    }
  };

  // ==========================================================
  // NOMINEE POSTAL CODE LOOKUP
  // ==========================================================

  const fetchNomineeAddressByPincode = async (
    pincode,
    preserveExisting = false,
  ) => {
    try {
      const response = await fetch(
        `https://api.postalpincode.in/pincode/${pincode}`,
      );

      const data = await response.json();

      if (data?.[0]?.Status !== "Success" || !data?.[0]?.PostOffice?.length) {
        setNomineeLocalityOptions([]);
        return;
      }

      const postOffices = data[0].PostOffice;

      setNomineeLocalityOptions(postOffices);

      if (!preserveExisting) {
        setForm((prev) => ({
          ...prev,
          nomineeLocality: "",
          nomineeCity: "",
          nomineeDistrict: "",
          nomineeDivision: "",
          nomineeState: "",
          nomineeCountry: "India",
        }));
      }
    } catch (error) {
      console.error("Nominee postal code lookup error:", error);

      setNomineeLocalityOptions([]);
    }
  };

  // ==========================================================
  // BILLING POSTAL CODE LOOKUP
  // ==========================================================

  const fetchBillingAddressByPincode = async (
    pincode,
    preserveExisting = false,
  ) => {
    try {
      const response = await fetch(
        `https://api.postalpincode.in/pincode/${pincode}`,
      );

      const data = await response.json();

      if (data?.[0]?.Status !== "Success" || !data?.[0]?.PostOffice?.length) {
        setBillingLocalityOptions([]);
        return;
      }

      const postOffices = data[0].PostOffice;

      setBillingLocalityOptions(postOffices);

      if (!preserveExisting) {
        setForm((prev) => ({
          ...prev,
          billAddLocality: "",
          billAddCity: "",
          billAddDistrict: "",
          billAddDivision: "",
          billAddState: "",
          billAddCountry: "India",
        }));
      }
    } catch (error) {
      console.error("Billing postal code lookup error:", error);

      setBillingLocalityOptions([]);
    }
  };

  // ==========================================================
  // CHANGE HANDLER
  // ==========================================================

  const handleChange = async (e) => {
    const { name, value, type, checked } = e.target;

    // ========================================================
    // CHECKBOX
    // ========================================================

    if (type === "checkbox") {
      setForm((prev) => ({
        ...prev,
        [name]: checked ? 1 : 0,
      }));

      return;
    }

    // ========================================================
    // CUSTOMER POSTAL CODE
    // ========================================================

    if (name === "postalCode") {
      const pincode = value.replace(/\D/g, "").slice(0, 6);

      setForm((prev) => ({
        ...prev,
        postalCode: pincode,

        ...(pincode.length < 6
          ? {
              locality: "",
              city: "",
              district: "",
              division: "",
              state: "",
            }
          : {}),
      }));

      if (pincode.length !== 6) {
        setLocalityOptions([]);
        return;
      }

      await fetchAddressByPincode(pincode);

      return;
    }

    // ========================================================
    // CUSTOMER LOCALITY
    // ========================================================

    if (name === "locality") {
      const selectedOffice = localityOptions.find(
        (office) => office.Name === value,
      );

      setForm((prev) => ({
        ...prev,

        locality: value,
        city:
          selectedOffice?.Block ||
          selectedOffice?.Division ||
          selectedOffice?.District ||
          "",
        district: selectedOffice?.District || "",
        division: selectedOffice?.Division || "",
        state: selectedOffice?.State || "",
        country: selectedOffice?.Country || "India",
      }));

      return;
    }

    // ========================================================
    // NOMINEE POSTAL CODE
    // ========================================================

    if (name === "nomineePostalCode") {
      const pincode = value.replace(/\D/g, "").slice(0, 6);

      setForm((prev) => ({
        ...prev,
        nomineePostalCode: pincode,

        ...(pincode.length < 6
          ? {
              nomineeLocality: "",
              nomineeCity: "",
              nomineeDistrict: "",
              nomineeDivision: "",
              nomineeState: "",
            }
          : {}),
      }));

      if (pincode.length !== 6) {
        setNomineeLocalityOptions([]);
        return;
      }

      await fetchNomineeAddressByPincode(pincode);

      return;
    }

    // ========================================================
    // NOMINEE LOCALITY
    // ========================================================

    if (name === "nomineeLocality") {
      const selectedOffice = nomineeLocalityOptions.find(
        (office) => office.Name === value,
      );

      setForm((prev) => ({
        ...prev,

        nomineeLocality: value,
        nomineeCity:
          selectedOffice?.Block ||
          selectedOffice?.Division ||
          selectedOffice?.District ||
          "",
        nomineeDistrict: selectedOffice?.District || "",
        nomineeDivision: selectedOffice?.Division || "",
        nomineeState: selectedOffice?.State || "",
        nomineeCountry: selectedOffice?.Country || "India",
      }));

      return;
    }

    // ========================================================
    // BILLING POSTAL CODE
    // ========================================================

    if (name === "billAddPostalCode") {
      const pincode = value.replace(/\D/g, "").slice(0, 6);

      setForm((prev) => ({
        ...prev,
        billAddPostalCode: pincode,

        ...(pincode.length < 6
          ? {
              billAddLocality: "",
              billAddCity: "",
              billAddDistrict: "",
              billAddDivision: "",
              billAddState: "",
              billAddCountry: "",
            }
          : {}),
      }));

      if (pincode.length !== 6) {
        setBillingLocalityOptions([]);
        return;
      }

      await fetchBillingAddressByPincode(pincode);

      return;
    }

    // ========================================================
    // BILLING LOCALITY
    // ========================================================

    if (name === "billAddLocality") {
      const selectedOffice = billingLocalityOptions.find(
        (office) => office.Name === value,
      );

      setForm((prev) => ({
        ...prev,

        billAddLocality: value,
        billAddCity:
          selectedOffice?.Block ||
          selectedOffice?.Division ||
          selectedOffice?.District ||
          "",
        billAddDistrict: selectedOffice?.District || "",
        billAddDivision: selectedOffice?.Division || "",
        billAddState: selectedOffice?.State || "",
        billAddCountry: selectedOffice?.Country || "India",
      }));

      return;
    }

    // ========================================================
    // NORMAL FIELDS
    // ========================================================

    setForm((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  // ==========================================================
  // LOAD CUSTOMER BY ID
  // ==========================================================

  const fetchCustomerById = async () => {
    if (!customerId) {
      return;
    }

    const token = localStorage.getItem("token");

    if (!token) {
      toast.error("Your session has expired. Please log in again.");

      localStorage.clear();

      return;
    }

    setLoading(true);

    try {
      const response = await fetch(GetbaseUrl_Url(`customer/${customerId}`), {
        method: "GET",
        headers: getHeaders(),
      });

      const result = await response.json();

      if (response.status === 401) {
        localStorage.clear();

        toast.error("Your session has expired. Please log in again.");

        return;
      }

      if (!response.ok) {
        throw new Error(
          result?.message || result?.error || "Failed to fetch customer.",
        );
      }

      if (!result?.success) {
        throw new Error(
          result?.message || result?.error || "Failed to fetch customer.",
        );
      }

      const data = result?.data || {};

      console.log("Customer data: ", data);

      const customer = data?.customer || {};
      const profile = data?.profile || {};
      const address = data?.address || {};
      const kyc = data?.kyc || {};
      const bank = data?.bank || {};
      const nominee = data?.nominee || {};
      const billingAddress = data?.billing_address || {};
      const settings = data?.settings || {};
      const shippingAddresses = Array.isArray(data?.shipping_addresses)
        ? data.shipping_addresses
        : [];

      // ==========================================================
      // SET FORM
      // ==========================================================

      setForm({
        ...EMPTY_FORM,

        // ========================================================
        // CUSTOMER / BASIC DETAILS
        // ========================================================

        fullName: customer.full_name || "",
        lastName: customer.last_name || "",
        guardianName: customer.guardian_name || "",
        userName: customer.user_name || "",
        email: customer.email || "",
        language: customer.language || "en",
        phoneCode: customer.phone_code || "91",
        phoneNumber: customer.phone || "",
        whatsappNumber: customer.whatsapp_number || "",
        loginUserType: customer.login_user_type || "customer",
        status: customer.status ?? "1",
        isVerified: customer.is_verified ?? "1",
        group: customer.group || "customer",
        aboutUs: customer.about_us || "",
        referralKey: customer.referral_key || "",
        referBy: customer.refer_by || "",
        salespersonId: customer.salesperson_id ?? "",
        profilePicture: customer.profile_picture || "",

        // ========================================================
        // PROFILE
        // ========================================================

        birthday: profile.birthday || "",
        anniversary: profile.anniversary || "",
        about: profile.about || "",
        age: profile.age || "",
        gender: profile.gender || "",
        occupation: profile.occupation || "",
        annualIncome: profile.annual_income || "",
        sourceOfIncome: profile.source_of_income || "",
        monthlyIncome: profile.monthly_income || "",
        companyName: profile.company_name || "",
        workExperience: profile.work_experience ?? "",
        profileUpdated: profile.profile_updated ?? "",
        emergencyContactName: profile.emergency_contact_name || "",
        emergencyContactRelation: profile.emergency_contact_relation || "",
        emergencyContactPhone: profile.emergency_contact_phone || "",
        emergencyContactEmail: profile.emergency_contact_email || "",
        emergencyContactAddress: profile.emergency_contact_address || "",
        additionalDocuments: profile.additional_documents || "",

        // ========================================================
        // ADDRESS
        // ========================================================

        address: address.address || "",
        locality: address.locality || "",
        city: address.city || "",
        district: address.district || "",
        division: address.division || "",
        area: address.area || "",
        landmark: address.landmark || "",
        state: address.state || "",
        country: address.country || "India",
        postalCode: address.postal_code ?? "",
        addressUpdated: address.address_updated ?? "",

        // ========================================================
        // KYC
        // ========================================================

        aadharNumber: kyc.aadhar_number || "",
        panNumber: kyc.pan_number || "",
        aadharNumberFrontPhoto: kyc.aadhar_number_front_photo || "",
        aadharNumberBackPhoto: kyc.aadhar_number_back_photo || "",
        panNumberFrontPhoto: kyc.pan_number_front_photo || "",
        panNumberBackPhoto: kyc.pan_number_back_photo || "",
        kycVerified: kyc.kyc_verified ?? "",
        kycType: kyc.kyc_type || "",
        kycStatus: kyc.kyc_status || "",
        kycCompleted: kyc.kyc_completed ?? "",
        kycVerifiedDate: kyc.kyc_verified_date || "",
        kycUpdated: kyc.kyc_updated ?? "",
        chequeNo: kyc.cheque_no || "",
        chequeLeaf: kyc.cheque_leaf || "",

        // ========================================================
        // BANK
        // ========================================================

        bankAcountHolderName: bank.bank_acount_holder_name || "",
        bankName: bank.bank_name || "",
        bankIfscCode: bank.bank_ifsc_code || "",
        bankBranch: bank.bank_branch || "",
        bankAccountNumber: bank.bank_account_number || "",
        confirmBankAccountNumber: bank.confirm_bank_account_number || "",
        bankUpiId: bank.bank_upi_id || "",
        bankVerificationStatus: bank.bank_verification_status || "",
        bankDocument: bank.bank_document || "",
        bankUpdated: bank.bank_updated ?? "",

        // ========================================================
        // NOMINEE
        // ========================================================

        nomineeName: nominee.nominee_name || "",
        nomineeGender: nominee.nominee_gender || "",
        nomineeRelationship: nominee.nominee_relationship || "",
        nomineeDob: nominee.nominee_dob || "",
        nomineeIdProofType: nominee.nominee_id_proof_type || "",
        nomineeIdProofNumber: nominee.nominee_id_proof_number || "",
        nomineeMobileNumber: nominee.nominee_mobile_number || "",
        nomineeEmail: nominee.nominee_email || "",
        nomineePhoto: nominee.nominee_photo || "",
        nomineeAadharCardFront: nominee.nominee_aadhar_card_front || "",
        nomineeAadharCardBack: nominee.nominee_aadhar_card_back || "",
        nomineePanCardFront: nominee.nominee_pan_card_front || "",
        nomineePanCardBack: nominee.nominee_pan_card_back || "",
        nomineeBankAcountHolderName:
          nominee.nominee_bank_acount_holder_name || "",
        nomineeBankName: nominee.nominee_bank_name || "",
        nomineeBankIfscCode: nominee.nominee_bank_ifsc_code || "",
        nomineeBankAccountNumber: nominee.nominee_bank_account_number || "",
        nomineeBankUpiId: nominee.nominee_bank_upi_id || "",
        nomineeBankBranch: nominee.nominee_bank_branch || "",
        nomineeAddress: nominee.nominee_address || "",
        nomineeArea: nominee.nominee_area || "",
        nomineeLocality: nominee.nominee_locality || "",
        nomineeCity: nominee.nominee_city || "",
        nomineeLandmark: nominee.nominee_landmark || "",
        nomineeDistrict: nominee.nominee_district || "",
        nomineeDivision: nominee.nominee_division || "",
        nomineeState: nominee.nominee_state || "",
        nomineeCountry: nominee.nominee_country || "",
        nomineePostalCode: nominee.nominee_postal_code || "",
        nomineeUpdated: nominee.nominee_updated ?? "",

        // ========================================================
        // BILLING
        // ========================================================

        billAddGst: billingAddress.bill_add_gst || "",
        billAddFullName: billingAddress.bill_add_full_name || "",
        billAddCompanyName: billingAddress.bill_add_company_name || "",
        billAddStreetAddress: billingAddress.bill_add_street_address || "",
        billAddLocality: billingAddress.bill_add_locality || "",
        billAddCity: billingAddress.bill_add_city || "",
        billAddDistrict: billingAddress.bill_add_district || "",
        billAddDivision: billingAddress.bill_add_division || "",
        billAddState: billingAddress.bill_add_state || "",
        billAddCountry: billingAddress.bill_add_country || "India",
        billAddPostalCode: billingAddress.bill_add_postal_code || "",
        billGstinNumber: billingAddress.bill_gstin_number || "",

        // ========================================================
        // SETTINGS
        // ========================================================

        notifyGoldRateFlag: settings.notify_gold_rate_flag ?? 1,
        notifyWhatsappPdfFlag: settings.notify_whatsapp_pdf_flag ?? 1,
        notifyWhatsappFlag: settings.notify_whatsapp_flag ?? 1,
        notifyWhatsappImageFlag: settings.notify_whatsapp_image_flag ?? 1,
        notifyFlag: settings.notify_flag ?? 1,
        userNotificationCount: settings.user_notification_count ?? 0,
        redeemByWeight: settings.redeem_by_weight ?? 0,
        redeemByCash: settings.redeem_by_cash ?? 0,
        redeemByShop: settings.redeem_by_shop ?? 0,
        redeemByProducts: settings.redeem_by_products ?? 0,

        // ========================================================
        // SHIPPING
        // ========================================================

        shippingAddresses: shippingAddresses,
      });

      const existingPostalCode =
        address.postalCode ?? address.postal_code ?? "";
      if (String(existingPostalCode).length === 6) {
        await fetchAddressByPincode(String(existingPostalCode), true);
      }

      const nomineePostalCode = nominee.nominee_postal_code || "";
      if (String(nomineePostalCode).length === 6) {
        await fetchNomineeAddressByPincode(String(nomineePostalCode), true);
      }

      const billingPostalCode = billingAddress.bill_add_postal_code || "";
      if (String(billingPostalCode).length === 6) {
        await fetchBillingAddressByPincode(String(billingPostalCode), true);
      }
    } catch (error) {
      console.error("Get customer by ID error:", error);

      toast.error(error?.message || "Failed to load customer.");

      navigate("/customers");
    } finally {
      setLoading(false);
    }
  };

  // ==========================================================
  // LOAD EDIT DATA
  // ==========================================================

  useEffect(() => {
    if (isEdit && customerId) {
      fetchCustomerById();
    } else {
      setForm(EMPTY_FORM);
    }
  }, [isEdit, customerId]);

  // ==========================================================
  // SUBMIT
  // ==========================================================

  const handleSubmit = async (e) => {
    e.preventDefault();

    // --------------------------------------------------------
    // VALIDATION
    // --------------------------------------------------------

    if (!form.fullName.trim()) {
      toast.error("Customer name is required.");
      setActiveSection("basic");
      return;
    }

    if (!form.phoneNumber.trim()) {
      toast.error("Mobile number is required.");
      setActiveSection("basic");
      return;
    }

    if (!/^\d{10}$/.test(form.phoneNumber.replace(/\D/g, ""))) {
      toast.error("Enter a valid 10-digit mobile number.");
      setActiveSection("basic");
      return;
    }

    if (form.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) {
      toast.error("Enter a valid email address.");
      setActiveSection("basic");
      return;
    }

    if (
      form.bankAccountNumber &&
      form.confirmBankAccountNumber &&
      form.bankAccountNumber !== form.confirmBankAccountNumber
    ) {
      toast.error("Bank account numbers do not match.");
      setActiveSection("bank");
      return;
    }

    const panRegex = /^[A-Z]{5}[0-9]{4}[A-Z]$/;

    if (form.panNumber && !panRegex.test(form.panNumber)) {
      toast.error("Please enter a valid PAN number (e.g. ABCDE1234F)");
      return;
    }

    const ifscRegex = /^[A-Z]{4}0[A-Z0-9]{6}$/;

    if (form.bankIfscCode && !ifscRegex.test(form.bankIfscCode)) {
      toast.error("Please enter a valid IFSC code (e.g. HDFC0001234)");
      return;
    }

    if (form.nomineeBankIfscCode && !ifscRegex.test(form.nomineeBankIfscCode)) {
      toast.error("Please enter a valid IFSC code (e.g. HDFC0001234)");
      return;
    }

    const gstinRegex = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][A-Z0-9][Z][A-Z0-9]$/;

    if (form.billGstinNumber && !gstinRegex.test(form.billGstinNumber)) {
      toast.error("Please enter a valid GSTIN (e.g. 22AAAAA0000A1Z5)");
      return;
    }

    setSubmitLoading(true);

    try {
      const payload = {
        // ======================================================
        // USER
        // ======================================================

        id: isEdit ? customerId : undefined,
        full_name: form.fullName.trim(),
        last_name: form.lastName.trim(),
        user_name: form.userName.trim(),
        email: form.email.trim(),
        language: form.language,
        phone_code: form.phoneCode,
        phone_number: form.phoneNumber.replace(/\D/g, ""),
        whatsapp_number: form.whatsappNumber.replace(/\D/g, ""),
        login_user_type: form.loginUserType,
        status: form.status,
        is_verified: form.isVerified,
        group: form.group,
        about_us: form.aboutUs,
        salesperson_id: form.salespersonId ? form.salespersonId : null,

        // ======================================================
        // PROFILE
        // ======================================================

        profile: {
          birthday: form.birthday,
          anniversary: form.anniversary,
          about: form.about,
          age: form.age,
          gender: form.gender,
          occupation: form.occupation,
          annual_income: form.annualIncome,
          source_of_income: form.sourceOfIncome,
          monthly_income: form.monthlyIncome,
          company_name: form.companyName,
          work_experience: form.workExperience
            ? Number(form.workExperience)
            : null,
          profile_updated: form.profileUpdated
            ? Number(form.profileUpdated)
            : null,
          emergency_contact_name: form.emergencyContactName,
          emergency_contact_relation: form.emergencyContactRelation,
          emergency_contact_phone: form.emergencyContactPhone,
          emergency_contact_email: form.emergencyContactEmail,
          emergency_contact_address: form.emergencyContactAddress,
          additional_documents: form.additionalDocuments,
        },

        // ======================================================
        // ADDRESS
        // ======================================================

        address: {
          address: form.address,
          locality: form.locality,
          city: form.city,
          district: form.district,
          division: form.division,
          area: form.area,
          landmark: form.landmark,
          state: form.state,
          country: form.country,
          postal_code: form.postalCode ? Number(form.postalCode) : null,
          address_updated: form.addressUpdated
            ? Number(form.addressUpdated)
            : null,
        },

        // ======================================================
        // KYC
        // ======================================================

        kyc: {
          aadhar_number: form.aadharNumber,
          pan_number: form.panNumber,
          aadhar_number_front_photo: form.aadharNumberFrontPhoto,
          aadhar_number_back_photo: form.aadharNumberBackPhoto,
          pan_number_front_photo: form.panNumberFrontPhoto,
          pan_number_back_photo: form.panNumberBackPhoto,
          kyc_verified: String(form.kycVerified),
          kyc_type: form.kycType,
          kyc_status: form.kycStatus,
          kyc_completed: form.kycCompleted ? Number(form.kycCompleted) : null,
          kyc_verified_date: form.kycVerifiedDate,
          kyc_updated: form.kycUpdated ? Number(form.kycUpdated) : null,
          cheque_no: form.chequeNo,
          cheque_leaf: form.chequeLeaf,
        },

        // ======================================================
        // BANK
        // ======================================================

        bank: {
          bank_acount_holder_name: form.bankAcountHolderName,
          bank_name: form.bankName,
          bank_ifsc_code: form.bankIfscCode,
          bank_branch: form.bankBranch,
          bank_account_number: form.bankAccountNumber,
          confirm_bank_account_number: form.confirmBankAccountNumber,
          bank_upi_id: form.bankUpiId,
          bank_verification_status: form.bankVerificationStatus,
          bank_document: form.bankDocument,
          bank_updated: form.bankUpdated ? Number(form.bankUpdated) : null,
        },

        // ======================================================
        // NOMINEE
        // ======================================================

        nominee: {
          nominee_name: form.nomineeName,
          nominee_gender: form.nomineeGender,
          nominee_relationship: form.nomineeRelationship,
          nominee_dob: form.nomineeDob,
          nominee_id_proof_type: form.nomineeIdProofType,
          nominee_id_proof_number: form.nomineeIdProofNumber,
          nominee_mobile_number: form.nomineeMobileNumber,
          nominee_email: form.nomineeEmail,
          nominee_photo: form.nomineePhoto,
          nominee_aadhar_card_front: form.nomineeAadharCardFront,
          nominee_aadhar_card_back: form.nomineeAadharCardBack,
          nominee_pan_card_front: form.nomineePanCardFront,
          nominee_pan_card_back: form.nomineePanCardBack,
          nominee_bank_acount_holder_name: form.nomineeBankAcountHolderName,
          nominee_bank_name: form.nomineeBankName,
          nominee_bank_ifsc_code: form.nomineeBankIfscCode,
          nominee_bank_account_number: form.nomineeBankAccountNumber,
          nominee_bank_upi_id: form.nomineeBankUpiId,
          nominee_bank_branch: form.nomineeBankBranch,
          nominee_address: form.nomineeAddress,
          nominee_area: form.nomineeArea,
          nominee_locality: form.nomineeLocality,
          nominee_city: form.nomineeCity,
          nominee_landmark: form.nomineeLandmark,
          nominee_district: form.nomineeDistrict,
          nominee_division: form.nomineeDivision,
          nominee_state: form.nomineeState,
          nominee_country: form.nomineeCountry,
          nominee_postal_code: form.nomineePostalCode,
          nominee_updated: form.nomineeUpdated
            ? Number(form.nomineeUpdated)
            : null,
        },

        // ======================================================
        // BILLING ADDRESS
        // ======================================================

        billing_address: {
          bill_add_gst: form.billAddGst,
          bill_add_full_name: form.billAddFullName,
          bill_add_company_name: form.billAddCompanyName,
          bill_add_street_address: form.billAddStreetAddress,
          bill_add_locality: form.billAddLocality,
          bill_add_city: form.billAddCity,
          bill_add_district: form.billAddDistrict,
          bill_add_division: form.billAddDivision,
          bill_add_state: form.billAddState,
          bill_add_country: form.billAddCountry,
          bill_add_postal_code: form.billAddPostalCode,
          bill_gstin_number: form.billGstinNumber,
        },

        // ======================================================
        // SETTINGS
        // ======================================================

        settings: {
          notify_gold_rate_flag: Number(form.notifyGoldRateFlag),
          notify_whatsapp_pdf_flag: Number(form.notifyWhatsappPdfFlag),
          notify_whatsapp_flag: Number(form.notifyWhatsappFlag),
          notify_whatsapp_image_flag: Number(form.notifyWhatsappImageFlag),
          notify_flag: Number(form.notifyFlag),
          user_notification_count: Number(form.userNotificationCount),
          redeem_by_weight: Number(form.redeemByWeight),
          redeem_by_cash: Number(form.redeemByCash),
          redeem_by_shop: Number(form.redeemByShop),
          redeem_by_products: Number(form.redeemByProducts),
        },

        // ======================================================
        // SHIPPING
        // ======================================================

        shipping_addresses: form.shippingAddresses,
      };

      const formData = new FormData();

      if (isEdit && customerId) {
        formData.append("id", String(customerId));
      }

      formData.append("full_name", payload.full_name || "");
      formData.append("last_name", payload.last_name || "");
      formData.append("guardian_name", payload.guardian_name || "");
      formData.append("user_name", payload.user_name || "");
      formData.append("email", payload.email || "");
      formData.append("phone_code", payload.phone_code || "");
      formData.append("phone_number", payload.phone_number || "");
      formData.append("whatsapp_number", payload.whatsapp_number || "");
      formData.append("language", payload.language || "");
      formData.append("status", payload.status || "");
      formData.append("is_verified", payload.is_verified || "");
      formData.append("group", payload.group || "");
      formData.append("about_us", payload.about_us || "");
      formData.append("referral_key", payload.referral_key || "");
      formData.append("refer_by", payload.refer_by || "");

      if (
        payload.salesperson_id !== null &&
        payload.salesperson_id !== undefined
      ) {
        formData.append("salesperson_id", String(payload.salesperson_id));
      }

      formData.append("profile", JSON.stringify(payload.profile || {}));
      formData.append("address", JSON.stringify(payload.address || {}));
      formData.append("bank", JSON.stringify(payload.bank || {}));
      formData.append("nominee", JSON.stringify(payload.nominee || {}));
      formData.append(
        "billing_address",
        JSON.stringify(payload.billing_address || {}),
      );
      formData.append("settings", JSON.stringify(payload.settings || {}));
      formData.append(
        "shipping_addresses",
        JSON.stringify(payload.shipping_addresses || []),
      );

      const kycData = {
        ...payload.kyc,

        aadhar_number_front_photo: undefined,
        aadhar_number_back_photo: undefined,
        pan_number_front_photo: undefined,
        pan_number_back_photo: undefined,
      };

      formData.append("kyc", JSON.stringify(kycData));

      if (form.profilePicture instanceof File) {
        formData.append("profile_picture", form.profilePicture);
      }

      // ============================================================
      // KYC FILES
      // ============================================================

      if (form.aadharNumberFrontPhoto instanceof File) {
        formData.append(
          "aadhar_number_front_photo",
          form.aadharNumberFrontPhoto,
        );
      }

      if (form.aadharNumberBackPhoto instanceof File) {
        formData.append("aadhar_number_back_photo", form.aadharNumberBackPhoto);
      }

      if (form.panNumberFrontPhoto instanceof File) {
        formData.append("pan_number_front_photo", form.panNumberFrontPhoto);
      }

      if (form.panNumberBackPhoto instanceof File) {
        formData.append("pan_number_back_photo", form.panNumberBackPhoto);
      }

      // BANK
      if (form.bankDocument instanceof File) {
        formData.append("bank_document", form.bankDocument);
      }

      // NOMINEE
      if (form.nomineePhoto instanceof File) {
        formData.append("nominee_photo", form.nomineePhoto);
      }

      if (form.nomineeAadharCardFront instanceof File) {
        formData.append(
          "nominee_aadhar_card_front",
          form.nomineeAadharCardFront,
        );
      }

      if (form.nomineeAadharCardBack instanceof File) {
        formData.append("nominee_aadhar_card_back", form.nomineeAadharCardBack);
      }

      if (form.nomineePanCardFront instanceof File) {
        formData.append("nominee_pan_card_front", form.nomineePanCardFront);
      }

      if (form.nomineePanCardBack instanceof File) {
        formData.append("nominee_pan_card_back", form.nomineePanCardBack);
      }

      // CHEQUE
      if (form.chequeLeaf instanceof File) {
        formData.append("cheque_leaf", form.chequeLeaf);
      }

      const response = await fetch(GetbaseUrl_Url("customer"), {
        method: "POST",
        headers: {
          ...(localStorage.getItem("token")
            ? {
                Authorization: `Bearer ${localStorage.getItem("token")}`,
              }
            : {}),
        },
        body: formData,
      });

      const result = await response.json();

      if (response.status === 401) {
        localStorage.clear();

        toast.error("Your session has expired. Please log in again.");

        return;
      }

      if (!response.ok) {
        throw new Error(
          result?.message || result?.error || "Failed to save customer.",
        );
      }

      if (!result?.success) {
        throw new Error(
          result?.message || result?.error || "Failed to save customer.",
        );
      }

      toast.success(
        result?.message ||
          (isEdit
            ? "Customer updated successfully."
            : "Customer created successfully."),
      );
      const {
        response: billingResponse,
        result: billingResult,
        payload: billingPayload,
      } = await submitBillingCustomer(form, {
        isEdit,
        customerId,
        customerCode: result?.data?.id,
      });

      console.log("Billing customer payload sent:", billingPayload);
      console.log("Billing customer response:", billingResult);

      navigate("/customers");
    } catch (error) {
      console.error("Customer submit error:", error);

      toast.error(error?.message || "Something went wrong.");
    } finally {
      setSubmitLoading(false);
    }
  };

  // ==========================================================
  // TABS
  // ==========================================================

  const sections = [
    {
      key: "basic",
      label: "Basic Details",
      icon: <User size={15} />,
    },
    {
      key: "profile",
      label: "Profile",
      icon: <User size={15} />,
    },
    {
      key: "address",
      label: "Address",
      icon: <MapPin size={15} />,
    },
    {
      key: "kyc",
      label: "KYC",
      icon: <ShieldCheck size={15} />,
    },
    {
      key: "bank",
      label: "Bank",
      icon: <Landmark size={15} />,
    },
    {
      key: "nominee",
      label: "Nominee",
      icon: <Users size={15} />,
    },
    {
      key: "billing",
      label: "Billing",
      icon: <Receipt size={15} />,
    },
    {
      key: "settings",
      label: "Settings",
      icon: <Settings size={15} />,
    },
  ];

  // ==========================================================
  // RENDER
  // ==========================================================

  return (
    <div className="mx-auto flex w-full flex-col overflow-hidden rounded-2xl border border-gray-200 bg-gray-50 shadow-sm">
      {/* ====================================================
						HEADER
				===================================================== */}

      <div
        className="
					flex
					items-center
					justify-between
					border-b
					border-gray-200
					bg-white
					px-6
					py-4
				"
      >
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate("/customers")}
            className="
								flex h-9 w-9 items-center justify-center rounded-lg
								border border-gray-200 bg-white text-gray-500
								transition hover:bg-gray-50 hover:text-gray-700
							"
            aria-label="Back to customers"
            title="Back to customers"
          >
            <span className="text-lg leading-none">←</span>
          </button>

          <div>
            <h2 className="text-xl font-bold text-green-800">
              {isEdit ? "Edit Customer" : "Add Customer"}
            </h2>

            <p className="mt-0.5 text-xs text-gray-500">
              {isEdit ? "Update customer details" : "Create a new customer"}
            </p>
          </div>
        </div>
      </div>

      {/* ====================================================
					SECTION NAVIGATION
					==================================================== */}

      <div className="shrink-0 overflow-x-auto border-b border-gray-200 bg-white scrollbar-thin">
        <div className="flex min-w-max items-center gap-1 px-3 sm:px-5">
          {sections.map((section) => (
            <button
              key={section.key}
              type="button"
              onClick={() => setActiveSection(section.key)}
              className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap border-b-2 px-3 py-3 text-[11px] font-semibold transition-colors sm:gap-2 sm:px-4 sm:text-xs
													${
                            activeSection === section.key
                              ? "border-green-800 text-green-800"
                              : "border-transparent text-gray-500 hover:border-gray-200 hover:text-gray-700"
                          }
				  `}
            >
              {section.icon}
              <span>{section.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* ====================================================
						BODY
				===================================================== */}

      <div className="px-3 py-4 sm:px-5 sm:py-5">
        {loading ? (
          <div
            className="
							flex
							min-h-[400px]
							items-center
							justify-center
						"
          >
            <div
              className="
								flex
								items-center
								gap-2
								text-sm
								text-gray-500
							"
            >
              <Loader2 size={20} className="animate-spin" />
              Loading customer details...
            </div>
          </div>
        ) : (
          <form id="customer-form" onSubmit={handleSubmit} autoComplete="off">
            {/* ==================================================
									BASIC
							=================================================== */}

            {activeSection === "basic" && (
              <Section
                title="Basic Customer Details"
                icon={<User size={17} className="text-green-700" />}
              >
                <Field label="Customer Name" required>
                  <input
                    name="fullName"
                    value={form.fullName}
                    onChange={handleChange}
                    className={inputClass}
                    placeholder="Enter customer name"
                  />
                </Field>

                <Field label="Last Name">
                  <input
                    name="lastName"
                    value={form.lastName}
                    onChange={handleChange}
                    className={inputClass}
                    placeholder="Enter last name"
                  />
                </Field>

                <Field label="Mobile Number" required>
                  <input
                    name="phoneNumber"
                    value={form.phoneNumber}
                    onChange={(e) => {
                      const value = e.target.value.replace(/\D/g, "");
                      handleChange({
                        target: {
                          name: "phoneNumber",
                          value,
                        },
                      });
                    }}
                    maxLength={10}
                    className={inputClass}
                    placeholder="Enter mobile number"
                  />
                </Field>

                <Field label="Email">
                  <input
                    type="email"
                    name="email"
                    value={form.email}
                    onChange={handleChange}
                    className={inputClass}
                    placeholder="Enter email"
                  />
                </Field>

                <Field label="Username">
                  <input
                    name="userName"
                    value={form.userName}
                    onChange={handleChange}
                    autoComplete="new-username"
                    className={inputClass}
                    placeholder="Enter username"
                  />
                </Field>

                <Field label="Language">
                  <select
                    name="language"
                    value={form.language}
                    onChange={handleChange}
                    className={selectClass}
                  >
                    <option value="en">English</option>
                    <option value="ta">Tamil</option>
                  </select>
                </Field>

                <Field label="Sales Person" required>
                  <SearchableSelect
                    options={salesPersonOptions}
                    value={String(form.salespersonId ?? "")}
                    onChange={(value) =>
                      setForm((prev) => ({
                        ...prev,
                        salespersonId: value,
                      }))
                    }
                    placeholder="Choose sales person"
                    loading={salesPersonLoading}
                    loadingText="Loading sales persons..."
                    onOpen={() => {
                      if (!salesPersonLoading) {
                        fetchSalesperson();
                      }
                    }}
                  />
                </Field>

                <Field label="Status">
                  <select
                    name="status"
                    value={form.status}
                    onChange={handleChange}
                    className={selectClass}
                  >
                    <option value="1">Active</option>
                    <option value="0">Inactive</option>
                  </select>
                </Field>

                <Field label="Verified">
                  <select
                    name="isVerified"
                    value={form.isVerified}
                    onChange={handleChange}
                    className={selectClass}
                  >
                    <option value="1">Verified</option>
                    <option value="0">Not Verified</option>
                  </select>
                </Field>

                <Field label="About Us">
                  <textarea
                    name="aboutUs"
                    value={form.aboutUs}
                    onChange={handleChange}
                    className={textareaClass}
                    placeholder="Enter about customer"
                  />
                </Field>
              </Section>
            )}

            {/* ==================================================
									PROFILE
							=================================================== */}

            {activeSection === "profile" && (
              <Section
                title="Profile Details"
                icon={<User size={17} className="text-green-700" />}
              >
                <Field label="Birthday">
                  <input
                    type="date"
                    name="birthday"
                    value={form.birthday}
                    onChange={handleChange}
                    className={inputClass}
                  />
                </Field>

                <Field label="Anniversary">
                  <input
                    type="date"
                    name="anniversary"
                    value={form.anniversary}
                    onChange={handleChange}
                    className={inputClass}
                  />
                </Field>

                <Field label="Age">
                  <input
                    name="age"
                    value={form.age}
                    maxLength={3}
                    onChange={(e) => {
                      const value = e.target.value.replace(/\D/g, "");
                      handleChange({
                        target: {
                          name: "age",
                          value,
                        },
                      });
                    }}
                    className={inputClass}
                    placeholder="Enter age"
                  />
                </Field>

                <Field label="Gender">
                  <select
                    name="gender"
                    value={form.gender}
                    onChange={handleChange}
                    className={selectClass}
                  >
                    <option value="">Select Gender</option>
                    <option value="male">Male</option>
                    <option value="female">Female</option>
                    <option value="other">Other</option>
                  </select>
                </Field>

                <Field label="Occupation">
                  <select
                    name="occupation"
                    value={form.occupation}
                    onChange={handleChange}
                    className={selectClass}
                  >
                    <option value="">Select Occupation</option>
                    <option value="employee">Employee</option>
                    <option value="business">Business</option>
                    <option value="self-employed">Self-employed</option>
                    <option value="farmer">Farmer</option>
                    <option value="retired">Retired</option>
                    <option value="student">Student</option>
                    <option value="other">Other</option>
                  </select>
                </Field>

                <Field label="Annual Income">
                  <select
                    name="annualIncome"
                    value={form.annualIncome}
                    onChange={handleChange}
                    className={selectClass}
                  >
                    <option value="">Select Annual Income</option>
                    <option value="below_1_lakh">Below 1 Lakh</option>
                    <option value="1_3_lakhs">1 - 3 Lakhs</option>
                    <option value="3_5_lakhs">3 - 5 Lakhs</option>
                    <option value="5_10_lakhs">5 - 10 Lakhs</option>
                    <option value="above_10_lakhs">Above 10 Lakhs</option>
                  </select>
                </Field>

                <Field label="Monthly Income">
                  <input
                    name="monthlyIncome"
                    value={form.monthlyIncome}
                    onChange={handleChange}
                    className={inputClass}
                    placeholder="Enter monthly income"
                  />
                </Field>

                <Field label="Source of Income">
                  <select
                    name="sourceOfIncome"
                    value={form.sourceOfIncome}
                    onChange={handleChange}
                    className={selectClass}
                  >
                    <option value="">Select Source of Income</option>
                    <option value="salary">Salary</option>
                    <option value="business">Business</option>
                    <option value="agriculture">Agriculture</option>
                    <option value="rental_income">Rental Income</option>
                    <option value="pension">Pension</option>
                    <option value="others">Others</option>
                  </select>
                </Field>

                <Field label="Company Name">
                  <input
                    name="companyName"
                    value={form.companyName}
                    onChange={handleChange}
                    className={inputClass}
                    placeholder="Enter company name"
                  />
                </Field>

                <Field label="Work Experience">
                  <input
                    name="workExperience"
                    value={form.workExperience}
                    maxLength={2}
                    onChange={(e) => {
                      const value = e.target.value.replace(/\D/g, "");
                      handleChange({
                        target: {
                          name: "workExperience",
                          value,
                        },
                      });
                    }}
                    className={inputClass}
                    placeholder="Years"
                  />
                </Field>

                <Field label="Emergency Contact Name">
                  <input
                    name="emergencyContactName"
                    placeholder="Enter emergency contact number"
                    value={form.emergencyContactName}
                    onChange={handleChange}
                    className={inputClass}
                  />
                </Field>

                <Field label="Emergency Contact Relation">
                  <select
                    name="emergencyContactRelation"
                    value={form.emergencyContactRelation}
                    onChange={handleChange}
                    className={selectClass}
                  >
                    <option value="">Select Relation</option>
                    <option value="father">Father</option>
                    <option value="mother">Mother</option>
                    <option value="spouse">Spouse</option>
                    <option value="son">Son</option>
                    <option value="daughter">Daughter</option>
                    <option value="brother">Brother</option>
                    <option value="sister">Sister</option>
                    <option value="friend">Friend</option>
                    <option value="relative">Relative</option>
                    <option value="others">Others</option>
                  </select>
                </Field>

                <Field label="Emergency Contact Phone">
                  <input
                    name="emergencyContactPhone"
                    placeholder="Enter emergency contact phone"
                    value={form.emergencyContactPhone}
                    maxLength={10}
                    onChange={(e) => {
                      const value = e.target.value.replace(/\D/g, "");
                      handleChange({
                        target: {
                          name: "emergencyContactPhone",
                          value,
                        },
                      });
                    }}
                    className={inputClass}
                  />
                </Field>

                <Field label="Emergency Contact Email">
                  <input
                    type="email"
                    name="emergencyContactEmail"
                    placeholder="Enter emergency contact email"
                    value={form.emergencyContactEmail}
                    onChange={handleChange}
                    className={inputClass}
                  />
                </Field>

                <Field label="About">
                  <textarea
                    name="about"
                    placeholder="Enter about"
                    value={form.about}
                    onChange={handleChange}
                    className={textareaClass}
                  />
                </Field>

                <div className="md:col-span-2">
                  <Field label="Emergency Contact Address">
                    <textarea
                      name="emergencyContactAddress"
                      placeholder="Enter emergency contact address"
                      value={form.emergencyContactAddress}
                      onChange={handleChange}
                      className={textareaClass}
                    />
                  </Field>
                </div>

                {/* ==================================================
		                PROFILE PICTURE
                    =================================================== */}

                <div className="md:col-span-4">
                  <div className="rounded-2xl border border-gray-200 bg-gradient-to-br from-green-50 via-white to-gray-50 p-5">
                    <div className="mb-4">
                      <div className="flex items-center gap-2">
                        <User size={17} className="text-green-700" />

                        <div>
                          <p className="text-sm font-semibold text-gray-800">
                            Profile Picture
                          </p>

                          <p className="mt-0.5 text-xs text-gray-500">
                            Upload a clear photo of the customer.
                          </p>
                        </div>
                      </div>
                    </div>

                    <ImageUploadCard
                      label="Customer Profile Picture"
                      value={form.profilePicture}
                      onChange={(file) =>
                        setForm((prev) => ({
                          ...prev,
                          profilePicture: file,
                        }))
                      }
                      onRemove={() =>
                        setForm((prev) => ({
                          ...prev,
                          profilePicture: "",
                        }))
                      }
                    />
                  </div>
                </div>
              </Section>
            )}

            {/* ==================================================
									ADDRESS
							=================================================== */}

            {activeSection === "address" && (
              <Section
                title="Customer Address"
                icon={<MapPin size={17} className="text-green-700" />}
              >
                <div className="md:col-span-2">
                  <Field label="Address">
                    <textarea
                      name="address"
                      value={form.address}
                      onChange={handleChange}
                      className={textareaClass}
                      placeholder="Enter address"
                    />
                  </Field>
                </div>

                <Field
                  label="Postal Code"
                  hint="Enter 6 digits to automatically fill location details"
                >
                  <div className="relative">
                    <input
                      type="text"
                      inputMode="numeric"
                      name="postalCode"
                      value={form.postalCode}
                      onChange={handleChange}
                      maxLength={6}
                      className={`${inputClass} pr-10`}
                      placeholder="Enter 6-digit postal code"
                    />

                    {form.postalCode.length === 6 && (
                      <div className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-green-600">
                        ✓
                      </div>
                    )}
                  </div>
                </Field>

                <Field label="Locality">
                  <select
                    name="locality"
                    value={form.locality}
                    onChange={handleChange}
                    className={selectClass}
                    disabled={!localityOptions.length}
                  >
                    <option value="">
                      {localityOptions.length
                        ? "Select Locality"
                        : "Enter Postal Code first"}
                    </option>

                    {localityOptions.map((office, index) => (
                      <option
                        key={`${office.Name}-${index}`}
                        value={office.Name}
                      >
                        {office.Name}
                      </option>
                    ))}
                  </select>
                </Field>

                <Field label="Area">
                  <input
                    name="area"
                    placeholder="Enter area"
                    value={form.area}
                    onChange={handleChange}
                    className={inputClass}
                  />
                </Field>

                <Field
                  label="City"
                  hint="Automatically filled from postal code"
                >
                  {" "}
                  <div className="relative">
                    {" "}
                    <input
                      name="city"
                      value={form.city}
                      onChange={handleChange}
                      className={`${inputClass} bg-gray-50 pr-16`}
                      placeholder="Auto-filled city"
                    />{" "}
                    {form.city && (
                      <span className=" pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 rounded-full bg-green-50 px-2 py-0.5 text-[9px] font-semibold text-green-700 ">
                        {" "}
                        AUTO{" "}
                      </span>
                    )}{" "}
                  </div>{" "}
                </Field>

                <Field label="District">
                  <input
                    name="district"
                    placeholder="Enter district"
                    value={form.district}
                    onChange={handleChange}
                    className={inputClass}
                  />
                </Field>

                <Field label="Division">
                  <input
                    name="division"
                    placeholder="Enter division"
                    value={form.division}
                    onChange={handleChange}
                    className={inputClass}
                  />
                </Field>

                <Field label="Landmark">
                  <input
                    name="landmark"
                    placeholder="Enter landmark"
                    value={form.landmark}
                    onChange={handleChange}
                    className={inputClass}
                  />
                </Field>

                <Field label="State">
                  <input
                    name="state"
                    placeholder="Enter state"
                    value={form.state}
                    onChange={handleChange}
                    className={inputClass}
                  />
                </Field>

                <Field label="Country">
                  <input
                    name="country"
                    value={form.country}
                    onChange={handleChange}
                    className={inputClass}
                  />
                </Field>
              </Section>
            )}

            {/* ==================================================
									KYC
							=================================================== */}

            {activeSection === "kyc" && (
              <Section
                title="KYC Details"
                icon={<ShieldCheck size={17} className="text-green-700" />}
              >
                <Field label="Aadhar Number">
                  <input
                    name="aadharNumber"
                    placeholder="Enter aadhar number"
                    value={form.aadharNumber}
                    maxLength={12}
                    inputMode="numeric"
                    onChange={(e) => {
                      const value = e.target.value
                        .replace(/\D/g, "")
                        .slice(0, 12);
                      handleChange({
                        target: {
                          name: "aadharNumber",
                          value,
                        },
                      });
                    }}
                    className={inputClass}
                  />
                </Field>

                <Field label="PAN Number">
                  <input
                    name="panNumber"
                    placeholder="Enter pan number"
                    value={form.panNumber}
                    maxLength={10}
                    style={{ textTransform: "uppercase" }}
                    onChange={(e) => {
                      const value = e.target.value
                        .toUpperCase()
                        .replace(/[^A-Z0-9]/g, "")
                        .slice(0, 10);
                      handleChange({
                        target: {
                          name: "panNumber",
                          value,
                        },
                      });
                    }}
                    className={inputClass}
                  />
                </Field>

                <Field label="KYC Type">
                  <select
                    name="kycType"
                    value={form.kycType}
                    onChange={handleChange}
                    className={selectClass}
                  >
                    <option value="">Select KYC Type</option>
                    <option value="online">Online</option>
                    <option value="offline">Offline</option>
                  </select>
                </Field>

                <Field label="KYC Status">
                  <select
                    name="kycStatus"
                    value={form.kycStatus}
                    onChange={handleChange}
                    className={selectClass}
                  >
                    <option value="">Select Status</option>
                    <option value="pending">Pending</option>
                    <option value="verified">Verified</option>
                    <option value="rejected">Rejected</option>
                  </select>
                </Field>

                <div className="md:col-span-4">
                  <div className="mb-4 rounded-xl border border-green-100 bg-green-50/50 px-4 py-3">
                    <div className="flex items-center gap-2">
                      <ShieldCheck size={17} className="text-green-700" />

                      <div>
                        <p className="text-xs font-semibold text-green-800">
                          KYC Documents
                        </p>
                        <p className="mt-0.5 text-[11px] text-green-700">
                          Upload clear images of the customer's identity
                          documents.
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <ImageUploadCard
                      label="Aadhar Front"
                      value={form.aadharNumberFrontPhoto}
                      onChange={(file) =>
                        setForm((prev) => ({
                          ...prev,
                          aadharNumberFrontPhoto: file,
                        }))
                      }
                      onRemove={() =>
                        setForm((prev) => ({
                          ...prev,
                          aadharNumberFrontPhoto: "",
                        }))
                      }
                    />

                    <ImageUploadCard
                      label="Aadhar Back"
                      value={form.aadharNumberBackPhoto}
                      onChange={(file) =>
                        setForm((prev) => ({
                          ...prev,
                          aadharNumberBackPhoto: file,
                        }))
                      }
                      onRemove={() =>
                        setForm((prev) => ({
                          ...prev,
                          aadharNumberBackPhoto: "",
                        }))
                      }
                    />

                    <ImageUploadCard
                      label="PAN Front"
                      value={form.panNumberFrontPhoto}
                      onChange={(file) =>
                        setForm((prev) => ({
                          ...prev,
                          panNumberFrontPhoto: file,
                        }))
                      }
                      onRemove={() =>
                        setForm((prev) => ({
                          ...prev,
                          panNumberFrontPhoto: "",
                        }))
                      }
                    />

                    <ImageUploadCard
                      label="PAN Back"
                      value={form.panNumberBackPhoto}
                      onChange={(file) =>
                        setForm((prev) => ({
                          ...prev,
                          panNumberBackPhoto: file,
                        }))
                      }
                      onRemove={() =>
                        setForm((prev) => ({
                          ...prev,
                          panNumberBackPhoto: "",
                        }))
                      }
                    />
                  </div>
                </div>

                <div className="md:col-span-4 flex-col gap-4">
                  <Field label="KYC Verified">
                    <label className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() =>
                          setForm((prev) => ({
                            ...prev,
                            kycVerified:
                              String(prev.kycVerified) === "1" ? "0" : "1",
                          }))
                        }
                        className={`
														relative
														h-6
														w-11
														rounded-full
														transition
														${Number(form.kycVerified) === 1 ? "bg-green-700" : "bg-gray-300"}
												`}
                      >
                        <span
                          className={`
														absolute
														top-1
														h-4
														w-4
														rounded-full
														bg-white
														transition
														${Number(form.kycVerified) === 1 ? "left-6" : "left-1"}
														 `}
                        />
                      </button>

                      <span className="text-sm text-gray-600">
                        {Number(form.kycVerified) === 1
                          ? "Verified"
                          : "Not Verified"}
                      </span>
                    </label>
                  </Field>
                </div>
              </Section>
            )}

            {/* ==================================================
									BANK
							=================================================== */}

            {activeSection === "bank" && (
              <Section
                title="Bank Details"
                icon={<Landmark size={17} className="text-green-700" />}
              >
                <Field label="Account Holder Name">
                  <input
                    name="bankAcountHolderName"
                    placeholder="Enter account holder name"
                    value={form.bankAcountHolderName}
                    onChange={handleChange}
                    className={inputClass}
                  />
                </Field>

                <Field label="Bank Name">
                  <input
                    name="bankName"
                    placeholder="Enter bank name"
                    value={form.bankName}
                    onChange={handleChange}
                    className={inputClass}
                  />
                </Field>

                <Field label="IFSC Code">
                  <input
                    name="bankIfscCode"
                    placeholder="Enter IFSC code"
                    value={form.bankIfscCode}
                    maxLength={11}
                    style={{ textTransform: "uppercase" }}
                    onChange={(e) => {
                      const value = e.target.value
                        .toUpperCase()
                        .replace(/[^A-Z0-9]/g, "")
                        .slice(0, 11);
                      handleChange({
                        target: {
                          name: "bankIfscCode",
                          value,
                        },
                      });
                    }}
                    className={inputClass}
                  />
                </Field>

                <Field label="Branch">
                  <input
                    name="bankBranch"
                    placeholder="Enter branch"
                    value={form.bankBranch}
                    onChange={handleChange}
                    className={inputClass}
                  />
                </Field>

                <Field label="Account Number">
                  <input
                    name="bankAccountNumber"
                    placeholder="Enter account number"
                    value={form.bankAccountNumber}
                    maxLength={16}
                    onChange={(e) => {
                      const value = e.target.value.replace(/\D/g, "");
                      handleChange({
                        target: {
                          name: "bankAccountNumber",
                          value,
                        },
                      });
                    }}
                    className={inputClass}
                  />
                </Field>

                <Field label="Confirm Account Number">
                  <input
                    name="confirmBankAccountNumber"
                    placeholder="Enter confirm account number"
                    value={form.confirmBankAccountNumber}
                    maxLength={16}
                    onChange={(e) => {
                      const value = e.target.value.replace(/\D/g, "");
                      handleChange({
                        target: {
                          name: "confirmBankAccountNumber",
                          value,
                        },
                      });
                    }}
                    className={inputClass}
                  />
                </Field>

                <Field label="UPI ID">
                  <input
                    name="bankUpiId"
                    placeholder="Enter UPI ID"
                    value={form.bankUpiId}
                    onChange={handleChange}
                    className={inputClass}
                  />
                </Field>

                <Field label="Verification Status">
                  <select
                    name="bankVerificationStatus"
                    value={form.bankVerificationStatus}
                    onChange={handleChange}
                    className={selectClass}
                  >
                    <option value="">Select Status</option>
                    <option value="pending">Pending</option>
                    <option value="verified">Verified</option>
                    <option value="rejected">Rejected</option>
                  </select>
                </Field>

                <div className="md:col-span-4">
                  <ImageUploadCard
                    label="Passbook / Cancelled Cheque"
                    value={form.bankDocument}
                    onChange={(file) =>
                      setForm((prev) => ({
                        ...prev,
                        bankDocument: file,
                      }))
                    }
                    onRemove={() =>
                      setForm((prev) => ({
                        ...prev,
                        bankDocument: "",
                      }))
                    }
                  />
                </div>
              </Section>
            )}

            {/* ==================================================
									NOMINEE
							=================================================== */}

            {activeSection === "nominee" && (
              <Section
                title="Nominee Details"
                icon={<Users size={17} className="text-green-700" />}
              >
                <Field label="Nominee Name">
                  <input
                    name="nomineeName"
                    placeholder="Enter nominee name"
                    value={form.nomineeName}
                    onChange={handleChange}
                    className={inputClass}
                  />
                </Field>

                <Field label="Gender">
                  <select
                    name="nomineeGender"
                    value={form.nomineeGender}
                    onChange={handleChange}
                    className={selectClass}
                  >
                    <option value="">Select Gender</option>
                    <option value="male">Male</option>
                    <option value="female">Female</option>
                    <option value="other">Other</option>
                  </select>
                </Field>

                <Field label="Relationship">
                  <input
                    name="nomineeRelationship"
                    placeholder="Enter relationship"
                    value={form.nomineeRelationship}
                    onChange={handleChange}
                    className={inputClass}
                  />
                </Field>

                <Field label="Date of Birth">
                  <input
                    type="date"
                    name="nomineeDob"
                    value={form.nomineeDob}
                    onChange={handleChange}
                    className={inputClass}
                  />
                </Field>

                <Field label="ID Proof Type">
                  <input
                    name="nomineeIdProofType"
                    placeholder="Enter ID proof type"
                    value={form.nomineeIdProofType}
                    onChange={handleChange}
                    className={inputClass}
                  />
                </Field>

                <Field label="ID Proof Number">
                  <input
                    name="nomineeIdProofNumber"
                    placeholder="Enter ID proof number"
                    value={form.nomineeIdProofNumber}
                    onChange={handleChange}
                    className={inputClass}
                  />
                </Field>

                <Field label="Mobile Number">
                  <input
                    name="nomineeMobileNumber"
                    placeholder="Enter nominee mobile number"
                    value={form.nomineeMobileNumber}
                    maxLength={10}
                    onChange={(e) => {
                      const value = e.target.value.replace(/\D/g, "");
                      handleChange({
                        target: {
                          name: "nomineeMobileNumber",
                          value,
                        },
                      });
                    }}
                    className={inputClass}
                  />
                </Field>

                <Field label="Email">
                  <input
                    type="email"
                    name="nomineeEmail"
                    placeholder="Enter nominee email"
                    value={form.nomineeEmail}
                    onChange={handleChange}
                    className={inputClass}
                  />
                </Field>

                <Field label="Bank Name">
                  <input
                    name="nomineeBankName"
                    placeholder="Enter nominee bank name"
                    value={form.nomineeBankName}
                    onChange={handleChange}
                    className={inputClass}
                  />
                </Field>

                <Field label="Bank Account Number">
                  <input
                    name="nomineeBankAccountNumber"
                    placeholder="Enter nominee account number"
                    value={form.nomineeBankAccountNumber}
                    maxLength={16}
                    onChange={(e) => {
                      const value = e.target.value.replace(/\D/g, "");
                      handleChange({
                        target: {
                          name: "nomineeBankAccountNumber",
                          value,
                        },
                      });
                    }}
                    className={inputClass}
                  />
                </Field>

                <Field label="Nominee IFSC Code">
                  <input
                    name="nomineeBankIfscCode"
                    placeholder="Enter IFSC code"
                    value={form.nomineeBankIfscCode}
                    maxLength={11}
                    style={{ textTransform: "uppercase" }}
                    onChange={(e) => {
                      const value = e.target.value
                        .toUpperCase()
                        .replace(/[^A-Z0-9]/g, "")
                        .slice(0, 11);
                      handleChange({
                        target: {
                          name: "nomineeBankIfscCode",
                          value,
                        },
                      });
                    }}
                    className={inputClass}
                  />
                </Field>

                <Field label="Bank UPI">
                  <input
                    name="nomineeBankUpiId"
                    placeholder="Enter Bank UPI ID"
                    value={form.nomineeBankUpiId}
                    onChange={handleChange}
                    className={inputClass}
                  />
                </Field>

                <Field label="Bank Branch">
                  <input
                    name="nomineeBankBranch"
                    placeholder="Enter nominee branch"
                    value={form.nomineeBankBranch}
                    onChange={handleChange}
                    className={inputClass}
                  />
                </Field>

                <div className="md:col-span-2">
                  <Field label="Nominee Address">
                    <textarea
                      name="nomineeAddress"
                      value={form.nomineeAddress}
                      onChange={handleChange}
                      className={textareaClass}
                      placeholder="Enter nominee address"
                    />
                  </Field>
                </div>

                <Field label="Nominee Postal Code">
                  <div className="relative">
                    <input
                      type="text"
                      inputMode="numeric"
                      name="nomineePostalCode"
                      value={form.nomineePostalCode}
                      onChange={handleChange}
                      maxLength={6}
                      className={`${inputClass} ${
                        form.nomineePostalCode?.length === 6 ? "pr-16" : ""
                      }`}
                      placeholder="Enter postal code"
                    />

                    {form.nomineePostalCode?.length === 6 && (
                      <span
                        className="
					pointer-events-none
					absolute
					right-3
					top-1/2
					-translate-y-1/2
					rounded-full
					bg-green-50
					px-2
					py-0.5
					text-[9px]
					font-semibold
					text-green-700
				"
                      >
                        LOOKUP
                      </span>
                    )}
                  </div>
                </Field>

                <Field label="Nominee Locality">
                  <select
                    name="nomineeLocality"
                    value={form.nomineeLocality}
                    onChange={handleChange}
                    className={selectClass}
                    disabled={!nomineeLocalityOptions.length}
                  >
                    <option value="">
                      {nomineeLocalityOptions.length
                        ? "Select Nominee Locality"
                        : "Enter Postal Code first"}
                    </option>

                    {nomineeLocalityOptions.map((office, index) => (
                      <option
                        key={`${office.Name}-${index}`}
                        value={office.Name}
                      >
                        {office.Name}
                      </option>
                    ))}
                  </select>
                </Field>

                <Field label="Nominee Area">
                  <input
                    name="nomineeArea"
                    value={form.nomineeArea}
                    onChange={handleChange}
                    className={inputClass}
                    placeholder="Enter area"
                  />
                </Field>

                <Field
                  label="Nominee City"
                  hint="Automatically filled from postal code"
                >
                  <div className="relative">
                    <input
                      name="nomineeCity"
                      value={form.nomineeCity}
                      onChange={handleChange}
                      className={`${inputClass} bg-gray-50 pr-16`}
                      placeholder="Auto-filled city"
                    />

                    {form.nomineeCity && (
                      <span
                        className="
                          pointer-events-none
                          absolute
                          right-3
                          top-1/2
                          -translate-y-1/2
                          rounded-full
                          bg-green-50
                          px-2
                          py-0.5
                          text-[9px]
                          font-semibold
                          text-green-700
                        "
                      >
                        AUTO
                      </span>
                    )}
                  </div>
                </Field>

                <Field label="Nominee District">
                  <input
                    name="nomineeDistrict"
                    value={form.nomineeDistrict}
                    onChange={handleChange}
                    className={`${inputClass} bg-gray-50`}
                    placeholder="Auto-filled district"
                  />
                </Field>

                <Field label="Nominee Division">
                  <input
                    name="nomineeDivision"
                    value={form.nomineeDivision}
                    onChange={handleChange}
                    className={`${inputClass} bg-gray-50`}
                    placeholder="Auto-filled division"
                  />
                </Field>

                <Field label="Nominee Landmark">
                  <input
                    name="nomineeLandmark"
                    value={form.nomineeLandmark}
                    onChange={handleChange}
                    className={inputClass}
                    placeholder="Enter landmark"
                  />
                </Field>

                <Field label="Nominee State">
                  <input
                    name="nomineeState"
                    value={form.nomineeState}
                    onChange={handleChange}
                    className={`${inputClass} bg-gray-50`}
                    placeholder="Auto-filled state"
                  />
                </Field>

                <Field label="Nominee Country">
                  <input
                    name="nomineeCountry"
                    value={form.nomineeCountry}
                    onChange={handleChange}
                    className={`${inputClass} bg-gray-50`}
                    placeholder="India"
                  />
                </Field>
              </Section>
            )}

            {/* ==================================================
									BILLING
							=================================================== */}

            {activeSection === "billing" && (
              <Section
                title="Billing Address"
                icon={<Receipt size={17} className="text-green-700" />}
              >
                <Field label="GSTIN Number">
                  <input
                    name="billGstinNumber"
                    placeholder="Enter GST IN number"
                    value={form.billGstinNumber}
                    maxLength={15}
                    style={{ textTransform: "uppercase" }}
                    onChange={(e) => {
                      const value = e.target.value
                        .toUpperCase()
                        .replace(/[^A-Z0-9]/g, "")
                        .slice(0, 15);
                      handleChange({
                        target: {
                          name: "billGstinNumber",
                          value,
                        },
                      });
                    }}
                    className={inputClass}
                  />
                </Field>

                <Field label="Full Name">
                  <input
                    name="billAddFullName"
                    placeholder="Enter full name"
                    value={form.billAddFullName}
                    onChange={handleChange}
                    className={inputClass}
                  />
                </Field>

                <Field label="Company Name">
                  <input
                    name="billAddCompanyName"
                    placeholder="Enter company name"
                    value={form.billAddCompanyName}
                    onChange={handleChange}
                    className={inputClass}
                  />
                </Field>

                <Field label="Street Address">
                  <input
                    name="billAddStreetAddress"
                    placeholder="Enter street address"
                    value={form.billAddStreetAddress}
                    onChange={handleChange}
                    className={inputClass}
                  />
                </Field>

                <Field
                  label="Postal Code"
                  hint="Enter 6 digits to automatically fill location details"
                >
                  <div className="relative">
                    <input
                      type="text"
                      inputMode="numeric"
                      name="billAddPostalCode"
                      value={form.billAddPostalCode || ""}
                      onChange={handleChange}
                      maxLength={6}
                      className={`${inputClass} pr-10`}
                      placeholder="Enter 6-digit postal code"
                    />

                    {form.billAddPostalCode?.length === 6 && (
                      <div className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-green-600">
                        ✓
                      </div>
                    )}
                  </div>
                </Field>

                <Field label="Locality">
                  <select
                    name="billAddLocality"
                    value={form.billAddLocality || ""}
                    onChange={handleChange}
                    className={selectClass}
                    disabled={!billingLocalityOptions.length}
                  >
                    <option value="">
                      {billingLocalityOptions.length
                        ? "Select Locality"
                        : "Enter Postal Code first"}
                    </option>

                    {billingLocalityOptions.map((office, index) => (
                      <option
                        key={`${office.Name}-${index}`}
                        value={office.Name}
                      >
                        {office.Name}
                      </option>
                    ))}
                  </select>
                </Field>

                <Field
                  label="City"
                  hint="Automatically filled from postal code"
                >
                  <input
                    name="billAddCity"
                    value={form.billAddCity || ""}
                    onChange={handleChange}
                    className={`${inputClass} bg-gray-50`}
                    placeholder="Auto-filled city"
                    readOnly
                  />
                </Field>

                <Field
                  label="District"
                  hint="Automatically filled from postal code"
                >
                  <input
                    name="billAddDistrict"
                    value={form.billAddDistrict || ""}
                    onChange={handleChange}
                    className={`${inputClass} bg-gray-50`}
                    placeholder="Auto-filled district"
                    readOnly
                  />
                </Field>

                <Field
                  label="Division"
                  hint="Automatically filled from postal code"
                >
                  <input
                    name="billAddDivision"
                    value={form.billAddDivision || ""}
                    onChange={handleChange}
                    className={`${inputClass} bg-gray-50`}
                    placeholder="Auto-filled division"
                    readOnly
                  />
                </Field>

                <Field
                  label="State"
                  hint="Automatically filled from postal code"
                >
                  <input
                    name="billAddState"
                    value={form.billAddState || ""}
                    onChange={handleChange}
                    className={`${inputClass} bg-gray-50`}
                    placeholder="Auto-filled state"
                    readOnly
                  />
                </Field>

                <Field
                  label="Country"
                  hint="Automatically filled from postal code"
                >
                  <input
                    name="billAddCountry"
                    value={form.billAddCountry || ""}
                    onChange={handleChange}
                    className={`${inputClass} bg-gray-50`}
                    placeholder="Auto-filled country"
                    readOnly
                  />
                </Field>
              </Section>
            )}

            {/* ==================================================
									SETTINGS
							=================================================== */}

            {activeSection === "settings" && (
              <Section
                title="Customer Settings"
                icon={<Settings size={17} className="text-green-700" />}
              >
                {[
                  ["notifyGoldRateFlag", "Notify Gold Rate"],
                  ["notifyWhatsappPdfFlag", "WhatsApp PDF"],
                  ["notifyWhatsappFlag", "WhatsApp Notification"],
                  ["notifyWhatsappImageFlag", "WhatsApp Image"],
                  ["notifyFlag", "Notification"],
                  ["redeemByWeight", "Redeem By Weight"],
                  ["redeemByCash", "Redeem By Cash"],
                  ["redeemByShop", "Redeem By Shop"],
                  ["redeemByProducts", "Redeem By Products"],
                ].map(([name, label]) => (
                  <label
                    key={name}
                    className="
													flex
													items-center
													justify-between
													rounded-lg
													border
													border-gray-200
													bg-gray-50
													px-4
													py-3
												"
                  >
                    <span
                      className="
													text-sm
													font-medium
													text-gray-700
												"
                    >
                      {label}
                    </span>

                    <input
                      type="checkbox"
                      name={name}
                      checked={Number(form[name]) === 1}
                      onChange={handleChange}
                      className="
														h-4
														w-4
														accent-green-700
													"
                    />
                  </label>
                ))}
              </Section>
            )}
          </form>
        )}
      </div>

      {/* ====================================================
						FOOTER
				===================================================== */}

      <div
        className="
					flex
					items-center
					justify-end
					gap-3
					border-t
					border-gray-200
					bg-white
					px-6
					py-4
				"
      >
        <button
          type="button"
          onClick={() => navigate("/customers")}
          disabled={submitLoading}
          className="
							rounded-lg
							border
							border-gray-300
							bg-white
							px-5
							py-2.5
							text-sm
							font-semibold
							text-gray-600
							hover:bg-gray-50
							disabled:opacity-50
						"
        >
          Cancel
        </button>

        <button
          type="submit"
          form="customer-form"
          disabled={loading || submitLoading}
          className="
							flex
							items-center
							gap-2
							rounded-lg
							bg-green-800
							px-6
							py-2.5
							text-sm
							font-semibold
							text-white
							transition
							hover:bg-green-900
							disabled:cursor-not-allowed
							disabled:opacity-60
						"
        >
          {submitLoading && <Loader2 size={17} className="animate-spin" />}

          {isEdit ? "Update Customer" : "Create Customer"}
        </button>
      </div>
    </div>

    // </div>
  );
};

export default CustomerPage;
