export const getDeviceDiagnosticsInfo = () => {
  const ua = navigator.userAgent || "";
  const platform = navigator.platform || "";

  // -------------------------
  // Browser
  // -------------------------
  let browser = "Unknown";
  let browserVersion = null;

  if (/Edg\/([\d.]+)/i.test(ua)) {
    browser = "Microsoft Edge";
    browserVersion = ua.match(/Edg\/([\d.]+)/i)?.[1] || null;
  } else if (/OPR\/([\d.]+)/i.test(ua)) {
    browser = "Opera";
    browserVersion = ua.match(/OPR\/([\d.]+)/i)?.[1] || null;
  } else if (/Chrome\/([\d.]+)/i.test(ua)) {
    browser = "Google Chrome";
    browserVersion = ua.match(/Chrome\/([\d.]+)/i)?.[1] || null;
  } else if (/Firefox\/([\d.]+)/i.test(ua)) {
    browser = "Mozilla Firefox";
    browserVersion = ua.match(/Firefox\/([\d.]+)/i)?.[1] || null;
  } else if (/Version\/([\d.]+).*Safari/i.test(ua)) {
    browser = "Safari";
    browserVersion = ua.match(/Version\/([\d.]+)/i)?.[1] || null;
  }

  // -------------------------
  // OS
  // -------------------------
  let os = "Unknown";
  let osVersion = null;

  // Windows
  if (/Windows NT 10.0/i.test(ua)) {
    os = "Windows";
    osVersion = "10/11";
  } else if (/Windows NT 6.3/i.test(ua)) {
    os = "Windows";
    osVersion = "8.1";
  } else if (/Windows NT 6.2/i.test(ua)) {
    os = "Windows";
    osVersion = "8";
  } else if (/Windows NT 6.1/i.test(ua)) {
    os = "Windows";
    osVersion = "7";
  }

  // Android
  else if (/Android ([\d.]+)/i.test(ua)) {
    os = "Android";
    osVersion = ua.match(/Android ([\d.]+)/i)?.[1] || null;
  }

  // iOS
  else if (/iPhone OS ([\d_]+)/i.test(ua)) {
    os = "iOS";
    osVersion =
      ua.match(/iPhone OS ([\d_]+)/i)?.[1]?.replace(/_/g, ".") || null;
  } else if (/CPU OS ([\d_]+)/i.test(ua)) {
    os = "iOS";
    osVersion = ua.match(/CPU OS ([\d_]+)/i)?.[1]?.replace(/_/g, ".") || null;
  }

  // macOS
  else if (/Mac OS X ([\d_]+)/i.test(ua)) {
    os = "macOS";
    osVersion = ua.match(/Mac OS X ([\d_]+)/i)?.[1]?.replace(/_/g, ".") || null;
  }

  // Linux
  else if (/Linux/i.test(ua)) {
    os = "Linux";
  }

  // -------------------------
  // Device type
  // -------------------------
  let deviceType = "Desktop";

  if (/Tablet|iPad/i.test(ua)) {
    deviceType = "Tablet";
  } else if (/Mobile|Android.*Mobile|iPhone|iPod/i.test(ua)) {
    deviceType = "Mobile";
  }

  // -------------------------
  // Device model
  // -------------------------
  let deviceModel = deviceType;

  if (/iPhone/i.test(ua)) {
    deviceModel = "iPhone";
  } else if (/iPad/i.test(ua)) {
    deviceModel = "iPad";
  } else if (/Android/i.test(ua)) {
    const modelMatch = ua.match(
      /Android[^;]*;\s*(?:[a-z]{2}-[a-z]{2};\s*)?([^;)]+?)(?:\s+Build\/[^;)]+)?[;) ]/i
    );

    if (modelMatch?.[1]) {
      deviceModel = modelMatch[1].trim();
    } else {
      deviceModel = "Android Device";
    }
  }

  // -------------------------
  // Platform
  // -------------------------
  let platformName = "web";

  if (/Android/i.test(ua)) {
    platformName = "android";
  } else if (/iPhone|iPad|iPod/i.test(ua)) {
    platformName = "ios";
  } else if (/Windows/i.test(ua)) {
    platformName = "windows";
  } else if (/Macintosh|Mac OS X/i.test(ua)) {
    platformName = "macos";
  } else if (/Linux/i.test(ua)) {
    platformName = "linux";
  }

  // -------------------------
  // Screen
  // -------------------------
  const screenResolution =
    typeof window !== "undefined" && window.screen
      ? `${window.screen.width}x${window.screen.height}`
      : null;

  // -------------------------
  // Timezone
  // -------------------------
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || null;

  // -------------------------
  // Language
  // -------------------------
  const language = navigator.language || null;

  // -------------------------
  // Device memory
  // -------------------------
  const deviceMemory = navigator.deviceMemory || null;

  // -------------------------
  // CPU cores
  // -------------------------
  const cpuCores = navigator.hardwareConcurrency || null;

  return {
    app_version: null,
    device_id: null,
    device_model: deviceModel,
    os_version: osVersion ? `${os} ${osVersion}` : os,
    platform: platformName,
    device_type: deviceType,
    browser,
    browser_version: browserVersion,
    screen_resolution: screenResolution,
    language,
    timezone,
    device_memory: deviceMemory,
    cpu_cores: cpuCores,
    user_agent: ua,
    ip_v4: null,
    ip_v6: null,

    lat_long: null,
  };
};
