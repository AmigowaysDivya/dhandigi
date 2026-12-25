// const isLocal = (typeof window !== "undefined")
//   ? window.location.hostname === "localhost"
//   : process.env.NODE_ENV !== "production";

// // const BASE = isLocal ? "http://localhost:5055" : "https://dhandigigold.com";
// // const BASE = isLocal ? "http://localhost:5055" : "https://dhandigi.dhandigigold.com";
// const BASE = isLocal ? "http://localhost:5055/api" : "https://dhandigi.dhandigigold.com/api";

// const GetbaseUrl_Url = (param, queryParams) => {
//   let url = `${BASE}/${param}`;

//   if (queryParams && typeof queryParams === "object") {
//     url += "?" + new URLSearchParams(queryParams).toString();
//   }

//   return url;
// };

// const baseUrl = BASE;
// export { GetbaseUrl_Url, baseUrl };

const isLocal =
  typeof window !== "undefined"
    ? window.location.hostname === "localhost" ||
      window.location.hostname === "127.0.0.1"
    : process.env.NODE_ENV !== "production";

const LOCAL_API_URL = "http://localhost:5055/api";
const LIVE_API_URL = "https://dhandigi.dhandigigold.com/api";

const GetbaseUrl_Url = (param, endpoint = "", queryParams) => {
  let base;

  if (param === "socketurl") {
    base = isLocal ? "http://localhost:6067" : "";
  } else {
    base = isLocal ? LOCAL_API_URL : LIVE_API_URL;

    if (param !== "url" && param !== "base_url") {
      if (endpoint && typeof endpoint === "object") {
        queryParams = endpoint;
      }
      endpoint = param || "";
    }
  }

  if (!base) {
    console.warn(`Invalid param passed: ${param}`);
    return "";
  }

  if (endpoint && typeof endpoint === "string") {
    endpoint = endpoint.replace(/^\/+/, "");

    let url = `${base.replace(/\/+$/, "")}/${endpoint}`;

    if (queryParams && typeof queryParams === "object") {
      const query = new URLSearchParams(queryParams).toString();
      if (query) url += (url.includes("?") ? "&" : "?") + query;
    }

    return url;
  }

  return base.endsWith("/") ? base : base + "/";
};

const baseUrl = GetbaseUrl_Url("url");

export { GetbaseUrl_Url, baseUrl };
