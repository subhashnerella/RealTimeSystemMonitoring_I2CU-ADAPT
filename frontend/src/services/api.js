import axios from "axios";

// API URL: /api on the same server as the dashboard (see .env.production)
export const API_BASE_URL = import.meta.env.VITE_API_URL || "/api";

// Create axios instance for API
const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
  headers: {
    "Content-Type": "application/json",
  },
});

// Signed out (session expired, or never signed in): App shows the sign-in page
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const url = error.config?.url || "";
    if (error.response?.status === 401 && !url.startsWith("/auth/")) {
      window.dispatchEvent(new Event("auth:signed-out"));
    }
    return Promise.reject(error);
  },
);

// Sign-in - matches backend routes in routes/auth.py
export const authAPI = {
  // Returns { username }; 401 if the name or password is wrong
  login: async (username, password) => {
    const response = await api.post("/auth/login", { username, password });
    return response.data;
  },

  logout: async () => {
    const response = await api.post("/auth/logout");
    return response.data;
  },

  // Returns { username } when signed in; 401 otherwise
  me: async () => {
    const response = await api.get("/auth/me");
    return response.data;
  },
};

// API - matches backend routes in routes/monitoring.py
export const monitoringAPI = {
  // Health check endpoint
  healthCheck: async () => {
    const response = await api.get("/health");
    return response.data;
  },

  // Get all carts with summary information
  // Returns: { carts: [...], total_carts: number }
  getAllCarts: async () => {
    const response = await api.get("/carts");
    return response.data;
  },

  // Get comprehensive status for a specific cart (includes all data types)
  // Returns: { cart_id, status, current_patient, file_transfers, tasks }
  getCartStatus: async (cartId) => {
    const response = await api.get(`/cart/${cartId}`);
    return response.data;
  },

  // Get only system status for a specific cart
  // Returns: recording, services, disk_space, processes, etc.
  getCartSystemStatus: async (cartId) => {
    const response = await api.get(`/cart/${cartId}/status`);
    return response.data;
  },

  // Get current patient info for a specific cart
  // Returns: current_patient, patient_history
  getCartPatient: async (cartId) => {
    const response = await api.get(`/cart/${cartId}/patient`);
    return response.data;
  },

  // Get file transfer history for a specific cart
  // Returns: transfers array with success/failure counts
  getCartTransfers: async (cartId) => {
    const response = await api.get(`/cart/${cartId}/transfers`);
    return response.data;
  },

  // Get AI processing tasks for a specific cart
  // Returns: tasks object with task details
  getCartTasks: async (cartId) => {
    const response = await api.get(`/cart/${cartId}/tasks`);
    return response.data;
  },

  // Get settings for a specific cart
  // Returns: settings object with settings details
  getCartSettings: async (cartId) => {
    const response = await api.get(`/cart/${cartId}/settings`);
    return response.data;
  },

  // Get folder cleanup history for a specific cart
  // Returns: history array with cleanup details and summary statistics
  getCartFolderCleanup: async (cartId) => {
    const response = await api.get(`/cart/${cartId}/folder_cleanup`);
    return response.data;
  },

  // Send system alert email (POST /cart/{cart_id}/alert)
  // body: { error_title, error_details, action_hint?, recipients? }
  sendSystemAlert: async (cartId, body) => {
    const response = await api.post(`/cart/${cartId}/alert`, body);
    return response.data;
  },
};

// Commands API - matches backend routes in routes/commands.py
export const commandsAPI = {
  // Send a command to a device
  // command: { action, camera_id?, auto_process? }
  sendCommand: async (deviceId, command) => {
    const response = await api.post(`/devices/${deviceId}/command`, command);
    return response.data;
  },

  // Get preview stream URL for a camera
  getPreviewUrl: (cartId, cameraId) => {
    return `${API_BASE_URL}/devices/${cartId}/preview/${cameraId}`;
  },

  // PTZ control for RGB camera (POST /devices/{id}/ptz, RabbitMQ)
  // ptz_command: "move" | "stop" | "zoom" | "focus" | "goto_preset" | "set_preset" | "clear_preset"
  // direction: "up" | "down" | "left" | "right" | "upleft" | "upright" | "downleft" | "downright"
  sendPtz: async (
    deviceId,
    {
      ptz_command,
      camera_id,
      direction = "up",
      speed = 4.0,
      duration = 0.3,
      preset_number = null,
    },
  ) => {
    const body = { ptz_command, camera_id, direction, speed, duration };
    if (preset_number != null) body.preset_number = preset_number;
    const response = await api.post(`/devices/${deviceId}/ptz`, body);
    return response.data;
  },
};

export default api;
