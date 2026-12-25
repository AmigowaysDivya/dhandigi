// import { useEffect, useState } from "react";
// import { useNavigate } from "react-router-dom";
// import { toast } from "sonner";
// import { Eye, EyeOff, Lock, Mail } from "lucide-react";
// import { GetbaseUrl_Url } from "../api/Urls";
// import { getDeviceDiagnosticsInfo } from "../utils/deviceInfo";

// export default function Login() {
//   const [email, setEmail] = useState("");
//   const [password, setPassword] = useState("");
//   const [show, setShow] = useState(false);
//   const [adminLogo, setAdminLogo] = useState("");
//   const navigate = useNavigate();

//   const handleLogin = async (e) => {
//     e.preventDefault();
//     try {
//       const deviceDiagnosticsInfo = getDeviceDiagnosticsInfo();
//       const res = await fetch(GetbaseUrl_Url("url", "login"), {
//         method: "POST",
//         headers: { "Content-Type": "application/json" },
//         body: JSON.stringify({
//           email,
//           password,
//           device_diagnostics_info: deviceDiagnosticsInfo,
//         }),
//       });

//       const data = await res.json();
//       if (!res.ok || !data.token)
//         throw new Error(data.message || "Login failed");
//       localStorage.setItem("isAuth", "true");
//       localStorage.setItem("token", data.token);
//       localStorage.setItem("user", JSON.stringify(data.user)); // <-- add this
//       toast.success(data.message || "Login successful");
//       navigate("/");
//     } catch (err) {
//       toast.error(err.message || "Invalid credentials");
//     }
//   };

//   useEffect(() => {
//     const fetchAdminLogo = async () => {
//       try {
//         const response = await fetch(
//           GetbaseUrl_Url("site-settings/admin-logo"),
//           {
//             method: "POST",
//             headers: {
//               "Content-Type": "application/json",
//             },
//           },
//         );

//         const result = await response.json();

//         if (result.success && result.data?.adminLogo) {
//           setAdminLogo(result.data.adminLogo);
//         }
//       } catch (error) {
//         console.error("Failed to fetch admin logo:", error);
//       }
//     };

//     fetchAdminLogo();
//   }, []);

//   console.log("Admin logo Login page: ", adminLogo);

//   return (
//     <div className="min-h-screen flex items-center justify-center bg-[#086656] p-6">
//       {/* Horizontal Container */}
//       <div className="w-full max-w-4xl bg-white rounded-3xl shadow-2xl flex flex-col md:flex-row overflow-hidden min-h-[450px]">
//         {/* Left Side: Branding / Visual */}
//         <div className="bg-[#086656] md:w-5/12 p-10 flex flex-col justify-center items-center text-center text-[#FEE595]">
//           <div className="w-24 h-24 bg-[#FEE595] rounded-full flex items-center justify-center mb-6 overflow-hidden">
//             {adminLogo ? (
//               <img
//                 src={adminLogo}
//                 alt="Admin Logo"
//                 className="w-full h-full object-contain p-3"
//               />
//             ) : (
//               <span className="text-[#086656] text-5xl font-bold">@</span>
//             )}
//           </div>
//           <h1 className="text-3xl font-bold mb-2">Admin Portal</h1>
//           <p className="text-[#FEE595]/80 text-sm">
//             Secure access to the Digigold management system.
//           </p>
//         </div>

//         {/* Right Side: Form */}
//         <div className="md:w-7/12 p-8 md:p-12 flex flex-col justify-center">
//           <h2 className="text-2xl font-bold text-[#086656] mb-6">
//             Welcome Back
//           </h2>

//           <form onSubmit={handleLogin} className="space-y-5">
//             <div className="space-y-1">
//               <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest">
//                 Email Address
//               </label>
//               <div className="relative">
//                 <Mail
//                   className="absolute left-3 top-3.5 text-gray-400"
//                   size={18}
//                 />
//                 <input
//                   type="email"
//                   required
//                   className="w-full h-12 pl-10 pr-3 rounded-xl bg-gray-50 border border-gray-200 focus:border-[#086656] outline-none transition"
//                   value={email}
//                   onChange={(e) => setEmail(e.target.value)}
//                 />
//               </div>
//             </div>

//             <div className="space-y-1">
//               <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest">
//                 Password
//               </label>
//               <div className="relative">
//                 <Lock
//                   className="absolute left-3 top-3.5 text-gray-400"
//                   size={18}
//                 />
//                 <input
//                   type={show ? "text" : "password"}
//                   required
//                   className="w-full h-12 pl-10 pr-10 rounded-xl bg-gray-50 border border-gray-200 focus:border-[#086656] outline-none transition"
//                   value={password}
//                   onChange={(e) => setPassword(e.target.value)}
//                 />
//                 <button
//                   type="button"
//                   onClick={() => setShow(!show)}
//                   className="absolute right-3 top-3.5 text-gray-400 hover:text-[#086656]"
//                 >
//                   {show ? <EyeOff size={18} /> : <Eye size={18} />}
//                 </button>
//               </div>
//             </div>

//             <button
//               type="submit"
//               className="w-full h-12 bg-[#086656] hover:bg-[#0a7a67] text-[#FEE595] font-bold rounded-xl transition-all shadow-lg shadow-[#086656]/20 mt-4"
//             >
//               LOGIN NOW
//             </button>
//           </form>
//         </div>
//       </div>
//     </div>
//   );
// }


import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Eye, EyeOff, Lock, Mail } from "lucide-react";
import { GetbaseUrl_Url } from "../api/Urls";
import { getDeviceDiagnosticsInfo } from "../utils/deviceInfo";

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [adminLogo, setAdminLogo] = useState("");
  const navigate = useNavigate();

  const handleLogin = async (e) => {
    e.preventDefault();
    try {
      const deviceDiagnosticsInfo = getDeviceDiagnosticsInfo();
      const res = await fetch(GetbaseUrl_Url("url", "login"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          password,
          device_diagnostics_info: deviceDiagnosticsInfo,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.token)
        throw new Error(data.message || "Login failed");

      localStorage.setItem("isAuth", "true");
      localStorage.setItem("token", data.token);
      localStorage.setItem("user", JSON.stringify(data.user));

      // Save all Billing keys (companyId, branchId, branches, authToken, etc.) in DigiGold localStorage
      if (data.billingAuth) {
        Object.entries(data.billingAuth).forEach(([key, value]) => {
          if (value !== undefined && value !== null) {
            localStorage.setItem(
              key,
              typeof value === "string" ? value : JSON.stringify(value)
            );
          }
        });
      }

      toast.success(data.message || "Login successful");
      navigate("/");
    } catch (err) {
      toast.error(err.message || "Invalid credentials");
    }
  };

  useEffect(() => {
    const fetchAdminLogo = async () => {
      try {
        const response = await fetch(
          GetbaseUrl_Url("site-settings/admin-logo"),
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
            },
          }
        );

        const result = await response.json();

        if (result.success && result.data?.adminLogo) {
          setAdminLogo(result.data.adminLogo);
        }
      } catch (error) {
        console.error("Failed to fetch admin logo:", error);
      }
    };

    fetchAdminLogo();
  }, []);

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#005344] p-6">
      {/* Horizontal Container */}
      <div className="w-full max-w-4xl bg-white rounded-3xl shadow-2xl flex flex-col md:flex-row overflow-hidden min-h-[450px]">
        {/* Left Side: Branding / Visual */}
        <div className="bg-[#005344] md:w-5/12 p-10 flex flex-col justify-center items-center text-center text-[#FEE595]">
          <div className="w-28 h-28 bg-white rounded-full flex items-center justify-center mb-6 overflow-hidden shadow-lg p-1.5">
            <img
              src="/favicon.png"
              alt="Dhan Logo"
              className="w-full h-full object-contain rounded-full"
            />
          </div>
          <h1 className="text-3xl font-bold mb-2">Admin Portal</h1>
          <p className="text-[#FEE595]/80 text-sm">
            Secure access to the Digigold management system.
          </p>
        </div>

        {/* Right Side: Form */}
        <div className="md:w-7/12 p-8 md:p-12 flex flex-col justify-center">
          <h2 className="text-2xl font-bold text-[#005344] mb-6">
            Welcome Back
          </h2>

          <form onSubmit={handleLogin} className="space-y-5">
            <div className="space-y-1">
              <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest">
                Email Address
              </label>
              <div className="relative">
                <Mail
                  className="absolute left-3 top-3.5 text-gray-400"
                  size={18}
                />
                <input
                  type="email"
                  required
                  className="w-full h-12 pl-10 pr-3 rounded-xl bg-gray-50 border border-gray-200 focus:border-[#005344] outline-none transition"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest">
                Password
              </label>
              <div className="relative">
                <Lock
                  className="absolute left-3 top-3.5 text-gray-400"
                  size={18}
                />
                <input
                  type={show ? "text" : "password"}
                  required
                  className="w-full h-12 pl-10 pr-10 rounded-xl bg-gray-50 border border-gray-200 focus:border-[#005344] outline-none transition"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <button
                  type="button"
                  onClick={() => setShow(!show)}
                  className="absolute right-3 top-3.5 text-gray-400 hover:text-[#005344]"
                >
                  {show ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              className="w-full h-12 bg-[#005344] hover:bg-[#003d32] text-[#FEE595] font-bold rounded-xl transition-all shadow-lg shadow-[#005344]/25 mt-4"
            >
              LOGIN NOW
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

// import { useEffect, useState } from "react";
// import { useNavigate } from "react-router-dom";
// import { toast } from "sonner";
// import { Eye, EyeOff, Lock, Mail } from "lucide-react";
// import { GetbaseUrl_Url } from "../api/Urls";
// import { getDeviceDiagnosticsInfo } from "../utils/deviceInfo";

// export default function Login() {
//   const [email, setEmail] = useState("");
//   const [password, setPassword] = useState("");
//   const [show, setShow] = useState(false);
//   const [adminLogo, setAdminLogo] = useState("");
//   const navigate = useNavigate();

//   const handleLogin = async (e) => {
//     e.preventDefault();
//     try {
//       const deviceDiagnosticsInfo = getDeviceDiagnosticsInfo();
//       const res = await fetch(GetbaseUrl_Url("url", "login"), {
//         method: "POST",
//         headers: { "Content-Type": "application/json" },
//         body: JSON.stringify({
//           email,
//           password,
//           device_diagnostics_info: deviceDiagnosticsInfo,
//         }),
//       });

//       const data = await res.json();
//       if (!res.ok || !data.token)
//         throw new Error(data.message || "Login failed");

//       localStorage.setItem("isAuth", "true");
//       localStorage.setItem("token", data.token);
//       localStorage.setItem("user", JSON.stringify(data.user));

//       // Save all Billing keys (companyId, branchId, branches, authToken, etc.) in DigiGold localStorage
//       if (data.billingAuth) {
//         Object.entries(data.billingAuth).forEach(([key, value]) => {
//           if (value !== undefined && value !== null) {
//             localStorage.setItem(
//               key,
//               typeof value === "string" ? value : JSON.stringify(value)
//             );
//           }
//         });
//       }

//       toast.success(data.message || "Login successful");
//       navigate("/");
//     } catch (err) {
//       toast.error(err.message || "Invalid credentials");
//     }
//   };

//   useEffect(() => {
//     const fetchAdminLogo = async () => {
//       try {
//         const response = await fetch(
//           GetbaseUrl_Url("site-settings/admin-logo"),
//           {
//             method: "POST",
//             headers: {
//               "Content-Type": "application/json",
//             },
//           }
//         );

//         const result = await response.json();

//         if (result.success && result.data?.adminLogo) {
//           setAdminLogo(result.data.adminLogo);
//         }
//       } catch (error) {
//         console.error("Failed to fetch admin logo:", error);
//       }
//     };

//     fetchAdminLogo();
//   }, []);

//   return (
//     <div className="min-h-screen flex items-center justify-center bg-[#01227d] p-6">
//       {/* Horizontal Container */}
//       <div className="w-full max-w-4xl bg-white rounded-3xl shadow-2xl flex flex-col md:flex-row overflow-hidden min-h-[450px]">
//         {/* Left Side: Branding / Visual */}
//         <div className="bg-[#01227d] md:w-5/12 p-10 flex flex-col justify-center items-center text-center text-[#FEE595]">
//           <div className="w-28 h-28 bg-white rounded-full flex items-center justify-center mb-6 overflow-hidden shadow-lg p-1.5">
//             <img
//               src="/Social Media Logo - 01.jpg"
//               alt="BSV Jewellers Logo"
//               className="w-full h-full object-contain rounded-full"
//             />
//           </div>
//           <h1 className="text-3xl font-bold mb-2">Admin Portal</h1>
//           <p className="text-[#FEE595]/80 text-sm">
//             Secure access to the Digigold management system.
//           </p>
//         </div>

//         {/* Right Side: Form */}
//         <div className="md:w-7/12 p-8 md:p-12 flex flex-col justify-center">
//           <h2 className="text-2xl font-bold text-[#0d3bb8] mb-6">
//             Welcome Back
//           </h2>

//           <form onSubmit={handleLogin} className="space-y-5">
//             <div className="space-y-1">
//               <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest">
//                 Email Address
//               </label>
//               <div className="relative">
//                 <Mail
//                   className="absolute left-3 top-3.5 text-gray-400"
//                   size={18}
//                 />
//                 <input
//                   type="email"
//                   required
//                   className="w-full h-12 pl-10 pr-3 rounded-xl bg-gray-50 border border-gray-200 focus:border-[#0d3bb8] outline-none transition"
//                   value={email}
//                   onChange={(e) => setEmail(e.target.value)}
//                 />
//               </div>
//             </div>

//             <div className="space-y-1">
//               <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest">
//                 Password
//               </label>
//               <div className="relative">
//                 <Lock
//                   className="absolute left-3 top-3.5 text-gray-400"
//                   size={18}
//                 />
//                 <input
//                   type={show ? "text" : "password"}
//                   required
//                   className="w-full h-12 pl-10 pr-10 rounded-xl bg-gray-50 border border-gray-200 focus:border-[#0d3bb8] outline-none transition"
//                   value={password}
//                   onChange={(e) => setPassword(e.target.value)}
//                 />
//                 <button
//                   type="button"
//                   onClick={() => setShow(!show)}
//                   className="absolute right-3 top-3.5 text-gray-400 hover:text-[#0d3bb8]"
//                 >
//                   {show ? <EyeOff size={18} /> : <Eye size={18} />}
//                 </button>
//               </div>
//             </div>

//             <button
//               type="submit"
//               className="w-full h-12 bg-[#0d3bb8] hover:bg-[#01227d] text-[#FEE595] font-bold rounded-xl transition-all shadow-lg shadow-[#0d3bb8]/25 mt-4"
//             >
//               LOGIN NOW
//             </button>
//           </form>
//         </div>
//       </div>
//     </div>
//   );
// }