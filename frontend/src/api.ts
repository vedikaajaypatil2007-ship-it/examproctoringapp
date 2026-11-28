const VITE_API_URL = import.meta.env.VITE_API_URL || "";
const API_BASE = VITE_API_URL
  ? `${VITE_API_URL}/api`
  : "/api";

console.log("Using API_BASE:", API_BASE);

// AUTH HEADERS
const getAuthHeaders = () => {
  const token = localStorage.getItem("token");

  return {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
};

// LOGIN
export const loginUser = async (data: any): Promise<any> => {
  try {
    const response = await fetch(`${API_BASE}/login`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(data),
    });

    const responseData = await response.json();

    if (response.ok && responseData.token) {
      localStorage.setItem("token", responseData.token);
    }

    return { ok: response.ok, ...responseData };
  } catch (error) {
    console.error("Login connection error:", error);
    return {
      ok: false,
      message: "Server connection failed. Please check the server.",
    };
  }
};

// ADMIN STATS
export const getAdminStats = async (): Promise<any> => {
  try {
    const response = await fetch(`${API_BASE}/admin/stats`, {
      headers: getAuthHeaders(),
    });
    const data = await response.json();
    return { ok: response.ok, ...data };
  } catch (error) {
    console.error("Admin stats connection error:", error);
    return { ok: false, message: "Server connection failed" };
  }
};

// FETCH ALL STUDENTS
export const fetchAllAdminStudents = async (): Promise<any> => {
  try {
    const response = await fetch(`${API_BASE}/admin/students`, {
      headers: getAuthHeaders(),
    });
    const data = await response.json();
    return { ok: response.ok, data };
  } catch (error) {
    console.error("Fetch students connection error:", error);
    return { ok: false, message: "Server connection failed", data: [] };
  }
};

// MONITORING STUDENTS
export const getMonitoringStudents = async (): Promise<any> => {
  try {
    const response = await fetch(`${API_BASE}/monitoring/students`, {
      headers: getAuthHeaders(),
    });
    const data = await response.json();
    return { ok: response.ok, data };
  } catch (error) {
    console.error("Monitoring error:", error);
    return { ok: false, data: [] };
  }
};

// STUDENT ACTIVITIES
export const getStudentActivities = async (studentId: string): Promise<any> => {
  try {
    const response = await fetch(
      `${API_BASE}/monitoring/activities/${studentId}`,
      { headers: getAuthHeaders() }
    );
    const data = await response.json();
    return { ok: response.ok, data };
  } catch (error) {
    console.error("Activities error:", error);
    return { ok: false, data: [] };
  }
};

// STUDENT EXAM HISTORY
export const getMyExams = async (): Promise<any> => {
  try {
    const response = await fetch(`${API_BASE}/exam/my-exams`, {
      headers: getAuthHeaders(),
    });
    const data = await response.json();
    return { ok: response.ok, data };
  } catch (error) {
    console.error("Exam history error:", error);
    return { ok: false, data: [] };
  }
};