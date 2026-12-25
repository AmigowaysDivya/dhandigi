import { GetbaseUrl_Url } from "./Urls";

export async function getNavigationOptions() {
  try {
    const token = localStorage.getItem("token");

    const response = await fetch(
      `${GetbaseUrl_Url("")}list-all-navigation`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({}),
      }
    );

    const json = await response.json();

    if (!response.ok || !json.success) {
      throw new Error(
        json.message || "Failed to fetch navigation list"
      );
    }

    return (json.data || []).map((item) => ({
      value: item.slug,
      label: item.name,
    }));
  } catch (error) {
    console.error("Navigation options error:", error);
    throw error;
  }
}