import {
  formatPhoneNumber,
  formatSystemDate,
} from "@/utils/commonfunctions";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { io } from "socket.io-client";
import {
  Search,
  Send,
  Check,
  CheckCheck,
  MessageCircle,
  User,
  CheckCircle,
  Clock,
  RefreshCw,
  Headset,
  ArrowLeft,
  UserPlus,
  Users,
  MoreVertical,
  LogOut,
  X,
  ChevronDown,
} from "lucide-react";
import { toast } from "sonner";
import { GetbaseUrl_Url, baseUrl } from "../../../api/Urls";
import { confirmToggle } from "../../../components/ui/ConfirmToggle";
import SearchableSelect from "../../../components/ui/SearchableSelect";
import ChatSwitcher from "./Chatswitcher";
const getToken = () => localStorage.getItem("token");

const getData = (response) => response?.data ?? response;

const getList = (response) => {
  const data = getData(response);

  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.conversations)) return data.conversations;
  if (Array.isArray(data?.messages)) return data.messages;
  if (Array.isArray(data?.data)) return data.data;

  return [];
};

const formatDate = (date) => { return formatSystemDate(date, ""); };

const getCustomerName = (conversation) => {
  const customer = conversation?.customer;

  return (
    customer?.fullName ||
    customer?.name ||
    customer?.customerId ||
    `Customer #${conversation?.customerId}`
  );
};

const getStatusColor = (status) => {
  switch (status) {
    case "WAITING":
      return "border-amber-200 bg-amber-50 text-amber-700";
    case "ASSIGNED":
      return "border-blue-200 bg-blue-50 text-blue-700";
    case "ACTIVE":
      return "border-emerald-200 bg-emerald-50 text-emerald-700";
    case "RESOLVED":
    case "CLOSED":
      return "border-gray-200 bg-gray-100 text-gray-500";
    default:
      return "border-gray-200 bg-gray-50 text-gray-600";
  }
};

const SupportChat = () => {
  const [conversations, setConversations] = useState([]);
  const [selectedConversation, setSelectedConversation] = useState(null);
  const [messages, setMessages] = useState([]);

  const [statusFilter, setStatusFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [messageText, setMessageText] = useState("");

  const [loading, setLoading] = useState(false);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [socketConnected, setSocketConnected] = useState(false);
  const [showScrollToLatest, setShowScrollToLatest] = useState(false);

  const [participants, setParticipants] = useState([]);
  const [participantsLoading, setParticipantsLoading] = useState(false);

  const [showAddAdminModal, setShowAddAdminModal] = useState(false);
  const [availableAdmins, setAvailableAdmins] = useState([]);
  const [adminSearch, setAdminSearch] = useState("");
  const [availableAdminsLoading, setAvailableAdminsLoading] = useState(false);
  const [addingAdmin, setAddingAdmin] = useState(false);

  const [showRaiseTicketModal, setShowRaiseTicketModal] = useState(false);
  const [supportEmployees, setSupportEmployees] = useState([]);
  const [employeesLoading, setEmployeesLoading] = useState(false);
  const [employeeDepartment, setEmployeeDepartment] = useState("ALL");
  const [selectedSupportEmployeeId, setSelectedSupportEmployeeId] = useState("");
  const [raisingTicket, setRaisingTicket] = useState(false);

  const [selectedParticipant, setSelectedParticipant] = useState(null);
  const [participantActionLoading, setParticipantActionLoading] =
    useState(false);

  const socketRef = useRef(null);
  const selectedConversationRef = useRef(null);
  const messagesContainerRef = useRef(null);
  const isAtLatestMessageRef = useRef(true);

  useEffect(() => {
    selectedConversationRef.current = selectedConversation;
  }, [selectedConversation]);

  const apiRequest = useCallback(async (endpoint, body = {}) => {
    const token = getToken();

    const response = await fetch(GetbaseUrl_Url(endpoint), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(body),
    });

    const result = await response.json();

    if (!response.ok || result.success === false) {
      const error = new Error(result.message || "Something went wrong");
      error.result = result;
      throw error;
    }

    return result;
  }, []);

  // Load conversation list
  const loadConversations = useCallback(async () => {
    try {
      setLoading(true);

      const result = await apiRequest("admin/support/list", {
        status: statusFilter === "ALL" ? undefined : statusFilter,
        page: 1,
        limit: 100,
      });

      setConversations(getList(result));
    } catch (error) {
      console.error("Conversation list error:", error);
      toast.error(error.message || "Unable to load conversations");
    } finally {
      setLoading(false);
    }
  }, [apiRequest, statusFilter]);

  // Load selected conversation messages
const loadMessages = useCallback(
  async (conversationId, silent = false) => {
    try {
      if (!silent) setMessagesLoading(true);
      const result = await apiRequest("admin/support/messages", { conversationId });
      setMessages(getList(result));
    } catch (error) {
      console.error("Message history error:", error);
      if (!silent) toast.error(error.message || "Unable to load messages");
    } finally {
      if (!silent) setMessagesLoading(false);
    }
  },
  [apiRequest],
);

  const loadParticipants = useCallback(
    async (conversationId) => {
      try {
        setParticipantsLoading(true);

        const result = await apiRequest("admin/support/participants", {
          conversationId,
        });

        const data = result?.data;

        setParticipants(
          Array.isArray(data)
            ? data
            : Array.isArray(data?.participants)
              ? data.participants
              : [],
        );
      } catch (error) {
        console.error("Participants loading error:", error);
        toast.error(error.message || "Unable to load participants");
      } finally {
        setParticipantsLoading(false);
      }
    },
    [apiRequest],
  );

  const loadersRef = useRef({});
useEffect(() => {
  loadersRef.current = { loadConversations, loadMessages, loadParticipants };
}, [loadConversations, loadMessages, loadParticipants]);

  // Load admins available to add
  const loadAvailableAdmins = useCallback(
    async (search = "") => {
      if (!selectedConversation) return;

      try {
        setAvailableAdminsLoading(true);

        const result = await apiRequest("admin/support/available-admins", {
          conversationId: selectedConversation.id,
          search,
        });

        setAvailableAdmins(getList(result));
      } catch (error) {
        console.error("Available admins error:", error);
        toast.error(error.message || "Unable to load admins");
      } finally {
        setAvailableAdminsLoading(false);
      }
    },
    [apiRequest, selectedConversation],
  );

  const loadSupportEmployees = useCallback(async () => {
    try {
      setEmployeesLoading(true);

      const result = await apiRequest("admin/support/employees");
      const employees = result?.data?.employees;
      if (!Array.isArray(employees)) {
        throw new Error("Employee list response was invalid");
      }
      setSupportEmployees(employees);
    } catch (error) {
      console.error("Support employees error:", error);
      toast.error(error.message || "Unable to load employees");
    } finally {
      setEmployeesLoading(false);
    }
  }, [apiRequest]);

  // Add admin to current conversation
  const handleAddParticipant = async (adminId) => {
    if (!selectedConversation || addingAdmin) return;

    try {
      setAddingAdmin(true);

      await apiRequest("admin/support/add-participant", {
        conversationId: selectedConversation.id,
        adminId,
      });

      toast.success("Admin added to conversation");

      setShowAddAdminModal(false);
      setAdminSearch("");
      setAvailableAdmins([]);

      await Promise.all([
        loadParticipants(selectedConversation.id),
        loadMessages(selectedConversation.id),
        loadConversations(),
      ]);
    } catch (error) {
      toast.error(error.message || "Unable to add admin");
    } finally {
      setAddingAdmin(false);
    }
  };

  // Remove another admin from conversation
  const handleRemoveParticipant = async () => {
    if (!selectedConversation || !selectedParticipant) return;

    if (
      !window.confirm(
        `Remove ${selectedParticipant.admin?.name || "this admin"} from this conversation?`,
      )
    ) {
      return;
    }

    try {
      setParticipantActionLoading(true);

      await apiRequest("admin/support/remove-participant", {
        conversationId: selectedConversation.id,
        adminId: selectedParticipant.adminId,
      });

      toast.success("Participant removed successfully");

      setSelectedParticipant(null);

      await Promise.all([
        loadParticipants(selectedConversation.id),
        loadMessages(selectedConversation.id),
        loadConversations(),
      ]);
    } catch (error) {
      toast.error(error.message || "Unable to remove participant");
    } finally {
      setParticipantActionLoading(false);
    }
  };

  // Logged-in admin leaves the conversation
  const handleLeaveConversation = async () => {
    if (!selectedConversation || participantActionLoading) return;

    if (!window.confirm("Are you sure you want to leave this conversation?")) {
      return;
    }

    try {
      setParticipantActionLoading(true);

      await apiRequest("admin/support/leave-conversation", {
        conversationId: selectedConversation.id,
      });

      toast.success("You left the conversation");

      if (socketRef.current?.connected) {
        socketRef.current.emit("support:leave", {
          conversationId: selectedConversation.id,
        });
      }

      setSelectedConversation(null);
      selectedConversationRef.current = null;
      setMessages([]);
      setParticipants([]);
      setSelectedParticipant(null);

      await loadConversations();
    } catch (error) {
      toast.error(error.message || "Unable to leave conversation");
    } finally {
      setParticipantActionLoading(false);
    }
  };

  // Connect Socket.IO
  useEffect(() => {
    const token = getToken();

    if (!token) {
      console.error("Admin authentication token is missing");
      return;
    }

const socket = io(baseUrl.replace(/\/api\/?$/, ""), {
  path: "/api/socket.io",
  transports: ["polling", "websocket"],
      auth: {
        token,
      },
      reconnection: true,
    });

    socketRef.current = socket;
      socket.onAny((event, ...args) => console.log("SOCKET EVENT:", event, args));

    socket.on("connect", () => {
      console.log("Support socket connected:", socket.id);
      setSocketConnected(true);

      const current = selectedConversationRef.current;

      if (current?.id) {
        socket.emit(
          "support:join",
          { conversationId: current.id },
          (response) => {
            if (!response?.success) {
              console.error(
                "Unable to rejoin support conversation:",
                response?.message,
              );
            }
          },
        );
      }
    });

    socket.on("disconnect", () => {
      setSocketConnected(false);
    });

    socket.on("connect_error", (error) => {
      console.error("Support socket error:", error.message);
      setSocketConnected(false);
    });

    // New customer conversation or message: refresh inbox
 socket.on("support:new-conversation", () => {
  loadersRef.current.loadConversations();
});

socket.on("support:new-message", (data) => {
  const current = selectedConversationRef.current;

  if (current && Number(data?.conversationId) === Number(current.id)) {
    const msg = data?.message;
    if (msg?.id) {
      setMessages((previous) =>
        previous.some((item) => item.id === msg.id) ? previous : [...previous, msg],
      );
    } else {
           loadersRef.current.loadMessages(current.id, true);
    }
  }
  loadersRef.current.loadConversations();
});

socket.on("support:message", (payload) => {
  const message =
    payload?.message && typeof payload.message === "object"
      ? payload.message
      : payload;

  const current = selectedConversationRef.current;
  if (current && Number(message?.conversationId) === Number(current.id)) {
    setMessages((previous) =>
      previous.some((item) => item.id === message.id)
        ? previous
        : [...previous, message],
    );
  }
  loadersRef.current.loadConversations();
});

socket.on("support:messages-read", (data) => {
      const current = selectedConversationRef.current;

      if (
        !current ||
        Number(data?.conversationId) !== Number(current.id) ||
        !Array.isArray(data.messageIds)
      ) {
        return;
      }

      const readMessageIds = new Set(data.messageIds.map(Number));
      setMessages((previous) =>
        previous.map((message) =>
          readMessageIds.has(Number(message.id))
            ? {
                ...message,
                isRead: true,
                readAt: data.readAt || new Date().toISOString(),
              }
            : message,
        ),
      );
    });

    socket.on("support:resolved", (data) => {
      if (
        Number(data?.conversationId) ===
        Number(selectedConversationRef.current?.id)
      ) {
        setSelectedConversation((current) =>
          current ? { ...current, ...data.conversation } : current,
        );
      }
           loadersRef.current.loadConversations();
    });

    socket.on("support:assigned", (data) => {
      if (
        Number(data?.conversationId) ===
        Number(selectedConversationRef.current?.id)
      ) {
        setSelectedConversation((current) =>
          current ? { ...current, ...data.conversation } : current,
        );
      }
        loadersRef.current.loadConversations();
    });

    socket.on("support:employee-assigned", (data) => {
      if (
        Number(data?.conversationId) ===
        Number(selectedConversationRef.current?.id)
      ) {
        setSelectedConversation((current) =>
          current ? { ...current, ...data.conversation } : current,
        );
      }
      loadConversations();
    });

    socket.on("support:participant-added", (data) => {
      if (
        Number(data?.conversationId) ===
        Number(selectedConversationRef.current?.id)
      ) {
        loadersRef.current.loadParticipants(data.conversationId);
      }
    });

    socket.on("support:participant-removed", (data) => {
      if (
        Number(data?.conversationId) ===
        Number(selectedConversationRef.current?.id)
      ) {
        loadersRef.current.loadParticipants(data.conversationId);
      }
    });

    socket.on("support:participant-left", (data) => {
      if (
        Number(data?.conversationId) ===
        Number(selectedConversationRef.current?.id)
      ) {
        loadersRef.current.loadParticipants(data.conversationId);
      }
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
}, []);

  useEffect(() => {
    loadConversations();
  }, [loadConversations]);

  const scrollToLatestMessage = useCallback((behavior = "smooth") => {
    const container = messagesContainerRef.current;
    if (!container) return;

    container.scrollTo({
      top: container.scrollHeight,
      behavior,
    });
    isAtLatestMessageRef.current = true;
    setShowScrollToLatest(false);
  }, []);

  // Keep the latest message in view unless the admin is reading older messages.
  useEffect(() => {
    if (isAtLatestMessageRef.current) {
      scrollToLatestMessage();
    }
  }, [messages, scrollToLatestMessage]);

  // Open conversation
  const openConversation = async (conversation) => {
    const previous = selectedConversationRef.current;

    if (previous && socketRef.current) {
      socketRef.current.emit("support:leave", {
        conversationId: previous.id,
      });
    }

    setSelectedConversation(conversation);
    selectedConversationRef.current = conversation;
    setMessages([]);
    isAtLatestMessageRef.current = true;
    setShowScrollToLatest(false);

    if (socketRef.current?.connected) {
      socketRef.current.emit(
        "support:join",
        { conversationId: conversation.id },
        (response) => {
          if (!response?.success) {
            toast.error(response?.message || "Unable to join conversation");
          }
        },
      );
    }

    await Promise.all([
      loadMessages(conversation.id),
      loadParticipants(conversation.id),
    ]);
  };

  // Send message
  const handleSendMessage = async (e) => {
    e.preventDefault();

    if (!messageText.trim() || !selectedConversation || sending) return;

    const conversationId = selectedConversation.id;
    const text = messageText.trim();
    const pendingId = `pending-${Date.now()}`;
    const pendingMessage = {
      id: pendingId,
      conversationId,
      senderType: "ADMIN",
      senderName: "You",
      message: text,
      createdAt: new Date().toISOString(),
      isRead: false,
      pending: true,
    };

    try {
      setSending(true);
      isAtLatestMessageRef.current = true;
      setMessages((previous) => [...previous, pendingMessage]);

      const result = await apiRequest("admin/support/send-message", {
        conversationId,
        message: text,
      });

      const updatedConversation = {
        ...selectedConversation,
        status: "ACTIVE",
      };
      setSelectedConversation(updatedConversation);
      selectedConversationRef.current = updatedConversation;
      setMessageText("");
      const savedMessage = result?.data;
      setMessages((previous) => {
        const withoutPending = previous.filter((item) => item.id !== pendingId);
        if (
          !savedMessage ||
          withoutPending.some((item) => item.id === savedMessage.id)
        ) {
          return withoutPending;
        }
        return [...withoutPending, savedMessage];
      });
      await loadConversations();
    } catch (error) {
      setMessages((previous) =>
        previous.filter((item) => item.id !== pendingId),
      );
      toast.error(error.message || "Unable to send message");
    } finally {
      setSending(false);
    }
  };

  // Assign conversation to logged-in admin
  const handleAssign = async () => {
    if (!selectedConversation) return;

    try {
      const result = await apiRequest("admin/support/assign", {
        conversationId: selectedConversation.id,
      });

      toast.success("Conversation assigned successfully");
      await loadConversations();
      await openConversation({
        ...selectedConversation,
        ...result.data,
      });
    } catch (error) {
      toast.error(error.message || "Unable to assign conversation");
    }
  };

  const handleRaiseTicket = async (employeeId) => {
    if (!selectedConversation || raisingTicket) return;

    try {
      setRaisingTicket(true);

      const result = await apiRequest("admin/support/assign-employee", {
        conversationId: selectedConversation.id,
        employeeId,
      });
      const updatedConversation = {
        ...selectedConversation,
        ...result.data,
      };

      setSelectedConversation(updatedConversation);
      selectedConversationRef.current = updatedConversation;
      setShowRaiseTicketModal(false);
      toast.success("Ticket raised successfully");

      await loadConversations();
    } catch (error) {
      if (error.result?.data) {
        const updatedConversation = {
          ...selectedConversation,
          ...error.result.data,
        };
        setSelectedConversation(updatedConversation);
        selectedConversationRef.current = updatedConversation;
        setShowRaiseTicketModal(false);
        await loadConversations();
      }

      toast.error(error.message || "Unable to raise ticket");
    } finally {
      setRaisingTicket(false);
    }
  };

  // Resolve conversation
  const handleResolve = async () => {
    if (!selectedConversation) return;

    const confirmed = await confirmToggle({
      title: "Resolve conversation?",
      text: "Are you sure you want to resolve this conversation?",
      confirmText: "Resolve",
    });
    if (!confirmed) return;

    try {
      await apiRequest("admin/support/resolve", {
        conversationId: selectedConversation.id,
      });

      toast.success("Conversation resolved successfully");

      setSelectedConversation(null);
      selectedConversationRef.current = null;
      setMessages([]);

      await loadConversations();
    } catch (error) {
      toast.error(error.message || "Unable to resolve conversation");
    }
  };

  const filteredConversations = useMemo(() => {
    const keyword = search.toLowerCase().trim();

    if (!keyword) return conversations;

    return conversations.filter((conversation) => {
      const name = getCustomerName(conversation).toLowerCase();
      const subject = (conversation.subject || "").toLowerCase();
      const phone = String(conversation.customer?.phoneNumber || "");

      return (
        name.includes(keyword) ||
        subject.includes(keyword) ||
        phone.includes(keyword) ||
        String(conversation.id).includes(keyword)
      );
    });
  }, [conversations, search]);

  const employeeDepartments = useMemo(
    () =>
      [...new Set(supportEmployees.map((employee) => employee.department))]
        .filter(Boolean)
        .sort((first, second) => first.localeCompare(second)),
    [supportEmployees],
  );
  const filteredEmployees = useMemo(
    () =>
      employeeDepartment === "ALL"
        ? supportEmployees
        : supportEmployees.filter(
            (employee) => employee.department === employeeDepartment,
          ),
    [employeeDepartment, supportEmployees],
  );
  const supportEmployeeOptions = useMemo(
    () =>
      filteredEmployees.map((employee) => ({
        value: employee.id,
        label: `${employee.name || "Employee"} - ${employee.department || "Others"}`,
      })),
    [filteredEmployees],
  );

  const isConversationOpen =
    selectedConversation &&
    !["RESOLVED", "CLOSED"].includes(selectedConversation.status);

  return (
    <>
      <div className="flex h-full min-h-0 flex-col overflow-hidden p-4 md:p-6">
        {/* Header */}
        <div className="mb-5 flex shrink-0 flex-wrap items-center justify-between gap-3">
           <div>
    {/* 👇 ADD THIS */}
    <div className="mb-3">
      <ChatSwitcher
        supportBadge={conversations.filter((c) => c.status === "WAITING").length}
      />
    </div>
    {/* 👆 */}

    <h1 className="text-2xl font-bold text-green-800">Customer Support</h1>
    <p className="text-sm text-gray-500 mt-1">
      Manage customer conversations and provide support.
    </p>
  </div>
    

          <div className="flex items-center gap-3">
            <span
              className={`flex items-center gap-2 text-xs font-medium px-3 py-2 rounded-full ${
                socketConnected
                  ? "bg-green-100 text-green-700"
                  : "bg-red-100 text-red-600"
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  socketConnected ? "bg-green-500" : "bg-red-500"
                }`}
              />
              {socketConnected ? "Live connected" : "Disconnected"}
            </span>

            <button
              onClick={loadConversations}
              className="p-2 border rounded-lg hover:bg-gray-50"
              title="Refresh"
            >
              <RefreshCw size={18} />
            </button>
          </div>
        </div>

        {/* Main three-panel layout */}
        <div className="grid min-h-0 flex-1 grid-cols-1 grid-rows-[minmax(0,0.4fr)_minmax(0,1fr)] gap-4 overflow-hidden lg:grid-cols-12 lg:grid-rows-1">
          {/* LEFT: Conversation list */}
          <div className="lg:col-span-3 flex min-h-0 flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
            <div className="border-b border-gray-100 p-4">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h2 className="font-semibold text-gray-900">Conversations</h2>
                  <p className="mt-0.5 text-xs text-gray-500">
                    {filteredConversations.length}{" "}
                    {filteredConversations.length === 1
                      ? "conversation"
                      : "conversations"}
                  </p>
                </div>
                <span className="flex h-8 min-w-8 items-center justify-center rounded-full bg-green-50 px-2 text-xs font-semibold text-green-700">
                  {conversations.length}
                </span>
              </div>

              <label className="relative block">
                <Search
                  size={17}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
                />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search name, phone or ID"
                  className="h-10 w-full rounded-xl border border-gray-200 bg-gray-50 pl-9 pr-3 text-sm text-gray-800 outline-none transition placeholder:text-gray-400 focus:border-green-500 focus:bg-white focus:ring-2 focus:ring-green-100"
                />
              </label>
            </div>

            <div className="border-b border-gray-100 px-3 py-3">
              <div className="flex flex-wrap gap-1.5">
                {["ALL", "WAITING", "ASSIGNED", "ACTIVE", "RESOLVED"].map(
                  (status) => (
                    <button
                      key={status}
                      type="button"
                      onClick={() => setStatusFilter(status)}
                      className={`rounded-full border px-2.5 py-1.5 text-[10px] font-semibold transition ${
                        statusFilter === status
                          ? "border-green-700 bg-green-700 text-white shadow-sm"
                          : "border-gray-200 bg-white text-gray-500 hover:border-green-200 hover:bg-green-50 hover:text-green-700"
                      }`}
                    >
                      {status === "ALL" ? "All" : status}
                    </button>
                  ),
                )}
              </div>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto bg-gray-50/50 p-2">
              {loading ? (
                <div className="p-8 text-center text-sm text-gray-500">
                  <RefreshCw
                    size={20}
                    className="mx-auto mb-2 animate-spin text-green-600"
                  />
                  Loading conversations...
                </div>
              ) : filteredConversations.length === 0 ? (
                <div className="flex h-full min-h-48 flex-col items-center justify-center rounded-xl border border-dashed border-gray-200 bg-white p-6 text-center text-gray-400">
                  <span className="flex h-11 w-11 items-center justify-center rounded-full bg-gray-100">
                    <MessageCircle size={21} />
                  </span>
                  <p className="mt-3 text-sm font-medium text-gray-600">
                    No conversations found
                  </p>
                  <p className="mt-1 text-xs text-gray-400">
                    Try another search or status filter.
                  </p>
                </div>
              ) : (
                filteredConversations.map((conversation) => {
                  const active = selectedConversation?.id === conversation.id;
                  const customerName = getCustomerName(conversation);
                  const initials = customerName
                    .split(/\s+/)
                    .filter(Boolean)
                    .slice(0, 2)
                    .map((part) => part.charAt(0).toUpperCase())
                    .join("");

                  return (
                    <button
                      key={conversation.id}
                      onClick={() => openConversation(conversation)}
                      className={`mb-2 w-full rounded-xl border p-3 text-left transition ${
                        active
                          ? "border-green-200 bg-green-50 shadow-sm ring-1 ring-green-100"
                          : "border-gray-100 bg-white hover:border-green-100 hover:bg-green-50/50"
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <span
                          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                            active
                              ? "bg-green-700 text-white"
                              : "bg-green-100 text-green-800"
                          }`}
                        >
                          {initials || <User size={17} />}
                        </span>

                        <span className="min-w-0 flex-1">
                          <span className="flex items-center justify-between gap-2">
                            <span className="truncate text-sm font-semibold text-gray-800">
                              {customerName}
                            </span>
                            <span className="shrink-0 text-[10px] text-gray-400">
                              {formatDate(
                                conversation.lastMessageAt ||
                                  conversation.createdAt,
                              )}
                            </span>
                          </span>

                          <span className="mt-1 block truncate text-xs text-gray-500">
                            {conversation.lastMessagePreview ||
                              conversation.subject ||
                              "New support conversation"}
                          </span>

                          <span className="mt-2.5 flex items-center justify-between gap-2">
                            <span
                              className={`inline-flex rounded-full border px-2 py-0.5 text-[9px] font-semibold tracking-wide ${getStatusColor(conversation.status)}`}
                            >
                              {conversation.status}
                            </span>

                            {conversation.unreadCount > 0 && (
                              <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-green-600 px-1.5 text-[10px] font-semibold text-white">
                                {conversation.unreadCount}
                              </span>
                            )}
                          </span>
                        </span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* MIDDLE: Chat */}
          <div className="lg:col-span-6 min-h-0 bg-white border rounded-xl overflow-hidden flex flex-col">
            {!selectedConversation ? (
              <div className="flex-1 flex flex-col items-center justify-center text-gray-400">
                <Headset size={55} className="mb-3" />
                <h3 className="text-lg font-semibold text-gray-600">
                  Customer Support Chat
                </h3>
                <p className="text-sm mt-1">
                  Select a conversation to start chatting.
                </p>
              </div>
            ) : (
              <>
                {/* Chat header */}
                <div className="p-4 border-b flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-full bg-green-100 text-green-700 flex items-center justify-center">
                      <User size={20} />
                    </div>

                    <div className="min-w-0">
                      <h3 className="font-semibold text-gray-800 truncate">
                        {getCustomerName(selectedConversation)}
                      </h3>
                      <p className="text-xs text-gray-500">
                        Conversation #{selectedConversation.id}
                      </p>
                    </div>
                  </div>

                  <span
                    className={`px-3 py-1 rounded-full text-xs font-semibold ${getStatusColor(selectedConversation.status)}`}
                  >
                    {selectedConversation.status}
                  </span>
                </div>

                {/* Messages */}
                <div className="relative min-h-0 flex-1">
                  <div
                    ref={messagesContainerRef}
                    onScroll={(event) => {
                      const container = event.currentTarget;
                      const atLatest =
                        container.scrollHeight -
                          container.scrollTop -
                          container.clientHeight <
                        80;
                      isAtLatestMessageRef.current = atLatest;
                      setShowScrollToLatest(!atLatest);
                    }}
                    className="h-full overflow-y-auto p-4 bg-gray-50 space-y-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                  >
                    {messagesLoading ? (
                      <p className="text-center text-sm text-gray-400">
                        Loading messages...
                      </p>
                    ) : messages.length === 0 ? (
                      <p className="text-center text-sm text-gray-400">
                        No messages yet.
                      </p>
                    ) : (
                      messages.map((message) => {
                        const isAdmin = message.senderType === "ADMIN";
                        const isSystem = message.senderType === "SYSTEM";

                        if (isSystem) {
                          return (
                            <div key={message.id} className="text-center">
                              <span className="text-xs text-gray-400 bg-white px-3 py-1 rounded-full">
                                {message.message}
                              </span>
                            </div>
                          );
                        }

                        return (
                          <div
                            key={message.id}
                            className={`flex ${isAdmin ? "justify-end" : "justify-start"}`}
                          >
                            <div
                              className={`max-w-[80%] rounded-xl px-4 py-3 shadow-sm ${
                                isAdmin
                                  ? "bg-green-600 text-white rounded-br-none"
                                  : "bg-white text-gray-800 rounded-bl-none"
                              }`}
                            >
                              {isAdmin && (
                                <p className="text-[11px] font-semibold mb-1 text-green-100">
                                  {message.senderName || "Admin"}
                                </p>
                              )}

                              <p className="text-sm whitespace-pre-wrap break-words">
                                {message.message}
                              </p>

                              <p
                                className={`text-[10px] mt-2 text-right ${
                                  isAdmin ? "text-green-100" : "text-gray-400"
                                } flex items-center justify-end gap-1`}
                              >
                                {formatDate(message.createdAt)}
                                {isAdmin &&
                                  (message.pending ? (
                                    <Check
                                      size={13}
                                      aria-label="Sending"
                                      title="Sending"
                                    />
                                  ) : message.isRead ? (
                                    <CheckCheck
                                      size={14}
                                      className="text-sky-300"
                                      aria-label="Read"
                                      title="Read"
                                    />
                                  ) : (
                                    <CheckCheck
                                      size={14}
                                      aria-label="Delivered"
                                      title="Delivered"
                                    />
                                  ))}
                              </p>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                  {showScrollToLatest && (
                    <button
                      type="button"
                      onClick={() => scrollToLatestMessage()}
                      aria-label="Go to latest message"
                      title="Go to latest message"
                      className="absolute bottom-4 right-5 flex h-10 w-10 items-center justify-center rounded-full border border-gray-200 bg-white text-gray-700 shadow-lg transition hover:bg-gray-100"
                    >
                      <ChevronDown size={20} />
                    </button>
                  )}
                </div>

                {/* Reply box */}
                {isConversationOpen ? (
                  <form
                    onSubmit={handleSendMessage}
                    className="p-4 border-t flex items-center gap-3"
                  >
                    <input
                      value={messageText}
                      onChange={(e) => setMessageText(e.target.value)}
                      placeholder="Type your reply..."
                      className="flex-1 border rounded-lg px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-green-500"
                    />

                    <button
                      type="submit"
                      disabled={!messageText.trim() || sending}
                      className="bg-green-600 hover:bg-green-700 disabled:opacity-50 text-white p-3 rounded-lg"
                    >
                      <Send size={18} />
                    </button>
                  </form>
                ) : (
                  <div className="p-4 border-t text-center text-sm text-gray-500">
                    This conversation is resolved or closed.
                  </div>
                )}
              </>
            )}
          </div>

          {/* RIGHT: Customer details */}
          <div className="hidden min-h-0 bg-white border rounded-xl overflow-hidden lg:col-span-3 lg:flex lg:flex-col">
            {!selectedConversation ? (
              <div className="flex-1 flex items-center justify-center text-gray-400 text-sm">
                Customer details will appear here.
              </div>
            ) : (
              <>
                <div className="p-4 border-b">
                  <h3 className="font-semibold text-gray-800">
                    Customer Details
                  </h3>
                </div>

                <div className="p-4 space-y-4 flex-1 overflow-y-auto">
                  <div className="text-center pb-4 border-b">
                    <div className="w-16 h-16 rounded-full bg-green-100 text-green-700 flex items-center justify-center mx-auto mb-3">
                      <User size={30} />
                    </div>

                    <h3 className="font-semibold text-gray-800">
                      {getCustomerName(selectedConversation)}
                    </h3>

                    <p className="text-xs text-gray-400 mt-1">
                      Customer ID: {selectedConversation.customerId}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs text-gray-400 mb-1">Mobile Number</p>
                    <p className="text-sm font-medium text-gray-700">
                      {formatPhoneNumber(
                        selectedConversation.customer,
                        "Not available",
                      )}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs text-gray-400 mb-1">Subject</p>
                    <p className="text-sm font-medium text-gray-700">
                      {selectedConversation.subject || "General Support"}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs text-gray-400 mb-1">Source</p>
                    <p className="text-sm font-medium text-gray-700">
                      {selectedConversation.source || "-"}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs text-gray-400 mb-1">Created At</p>
                    <p className="text-sm font-medium text-gray-700">
                      {formatDate(selectedConversation.createdAt)}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs text-gray-400 mb-1">Assigned Admin</p>
                    <p className="text-sm font-medium text-gray-700">
                      {selectedConversation.assignedAdmin?.name ||
                        selectedConversation.assignedAdminId ||
                        "Not assigned"}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs text-gray-400 mb-1">
                      Ticket Assignee
                    </p>
                    <p className="text-sm font-medium text-gray-700">
                      {selectedConversation.employeeAssigneeName ||
                        "Not assigned"}
                    </p>
                    {selectedConversation.employeeAssigneeDepartment && (
                      <p className="text-xs text-gray-500 mt-1">
                        {selectedConversation.employeeAssigneeDepartment}
                      </p>
                    )}
                  </div>

                  <div className="border-t pt-4">
                    <div className="flex items-center justify-between mb-3">
                      <div>
                        <h4 className="font-semibold text-gray-800 flex items-center gap-2">
                          <Users size={17} />
                          Participants
                        </h4>

                        <p className="text-xs text-gray-400 mt-1">
                          {participants.length} active admin(s)
                        </p>
                      </div>

                      {/* {isConversationOpen && (
                        <button
                          onClick={() => {
                            setAdminSearch("");
                            setShowAddAdminModal(true);
                            loadAvailableAdmins("");
                          }}
                          className="flex items-center gap-1 text-xs font-medium text-green-700 hover:text-green-800"
                        >
                          <UserPlus size={15} />
                          Add
                        </button>
                      )} */}
                    </div>

                    {participantsLoading ? (
                      <p className="text-sm text-gray-400">
                        Loading participants...
                      </p>
                    ) : participants.length === 0 ? (
                      <p className="text-sm text-gray-400">
                        No participants found.
                      </p>
                    ) : (
                      <div className="space-y-3">
                        {participants.map((participant) => (
                          <div
                            key={participant.id}
                            className="flex items-center gap-2"
                          >
                            <div className="w-9 h-9 rounded-full bg-green-100 text-green-700 flex items-center justify-center font-semibold text-sm">
                              {participant.admin?.name
                                ?.charAt(0)
                                ?.toUpperCase() || "A"}
                            </div>

                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-medium text-gray-800 truncate">
                                {participant.admin?.name || "Admin"}
                                {participant.isCurrentAdmin ? " (You)" : ""}
                              </p>

                              <p className="text-xs text-gray-400">
                                {participant.role === "PRIMARY"
                                  ? "Primary Admin"
                                  : "Group Member"}
                              </p>
                            </div>

                            {participant.role === "PRIMARY" ? (
                              <span className="text-[10px] text-green-700 font-semibold">
                                PRIMARY
                              </span>
                            ) : (
                              !participant.isCurrentAdmin && (
                                <button
                                  onClick={() =>
                                    setSelectedParticipant(participant)
                                  }
                                  className="p-1.5 rounded hover:bg-gray-100 text-gray-500"
                                  title="Participant actions"
                                >
                                  <MoreVertical size={17} />
                                </button>
                              )
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    {participants.some(
                      (participant) =>
                        participant.isCurrentAdmin &&
                        participant.role !== "PRIMARY",
                    ) && (
                      <button
                        onClick={handleLeaveConversation}
                        disabled={participantActionLoading}
                        className="w-full mt-4 flex items-center justify-center gap-2 border border-red-200 text-red-600 hover:bg-red-50 rounded-lg py-2 text-sm font-medium disabled:opacity-50"
                      >
                        <LogOut size={16} />
                        Leave Conversation
                      </button>
                    )}
                  </div>
                </div>

                <div className="p-4 border-t space-y-2">
                  {selectedConversation.status === "WAITING" && (
                    <button
                      onClick={handleAssign}
                      className="w-full flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg py-2.5 text-sm font-medium"
                    >
                      <User size={16} />
                      Assign to Me
                    </button>
                  )}

                  {isConversationOpen && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setEmployeeDepartment("ALL");
                          setSelectedSupportEmployeeId("");
                          setShowRaiseTicketModal(true);
                          if (supportEmployees.length === 0) {
                            loadSupportEmployees();
                          }
                        }}
                        className="w-full flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg py-2.5 text-sm font-medium"
                      >
                        <Headset size={16} />
                        Raise Ticket
                      </button>

                      <button
                        onClick={handleResolve}
                        className="w-full flex items-center justify-center gap-2 bg-green-600 hover:bg-green-700 text-white rounded-lg py-2.5 text-sm font-medium"
                      >
                        <CheckCircle size={16} />
                        Resolve Conversation
                      </button>
                    </>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* ADD ADMIN MODAL */}
      {showAddAdminModal && (
        <div
          className="fixed inset-0 z-[100] bg-black/50 flex items-center justify-center p-4"
          onClick={() => {
            if (!addingAdmin) setShowAddAdminModal(false);
          }}
        >
          <div
            className="bg-white w-full max-w-md rounded-xl shadow-xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between p-4 border-b">
              <div>
                <h3 className="font-semibold text-gray-800">
                  Add Admin to Conversation
                </h3>
                <p className="text-xs text-gray-500 mt-1">
                  Select an admin to join this support conversation.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setShowAddAdminModal(false)}
                disabled={addingAdmin}
                className="p-2 rounded-lg hover:bg-gray-100"
              >
                <X size={19} />
              </button>
            </div>

            <div className="p-4">
              <div className="relative mb-4">
                <Search
                  size={17}
                  className="absolute left-3 top-3 text-gray-400"
                />

                <input
                  value={adminSearch}
                  onChange={(e) => {
                    const value = e.target.value;
                    setAdminSearch(value);
                    loadAvailableAdmins(value);
                  }}
                  placeholder="Search admin by name or email..."
                  className="w-full pl-9 pr-3 py-2.5 border rounded-lg text-sm outline-none focus:ring-2 focus:ring-green-500"
                />
              </div>

              <div className="max-h-72 overflow-y-auto space-y-2">
                {availableAdminsLoading ? (
                  <p className="text-center text-sm text-gray-400 py-8">
                    Loading admins...
                  </p>
                ) : availableAdmins.length === 0 ? (
                  <p className="text-center text-sm text-gray-400 py-8">
                    No available admins found.
                  </p>
                ) : (
                  availableAdmins.map((admin) => (
                    <div
                      key={admin.id}
                      className="flex items-center justify-between gap-3 p-3 border rounded-lg hover:bg-gray-50"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 shrink-0 rounded-full bg-green-100 text-green-700 flex items-center justify-center font-semibold">
                          {admin.name?.charAt(0)?.toUpperCase() || "A"}
                        </div>

                        <div className="min-w-0">
                          <p className="text-sm font-medium text-gray-800 truncate">
                            {admin.name || "Admin"}
                          </p>
                          <p className="text-xs text-gray-500 truncate">
                            {admin.email || ""}
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleAddParticipant(admin.id)}
                        disabled={addingAdmin}
                        className="shrink-0 px-3 py-2 bg-green-600 hover:bg-green-700 text-white rounded-lg text-xs font-medium disabled:opacity-50"
                      >
                        {addingAdmin ? "Adding..." : "Add"}
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* RAISE TICKET MODAL */}
      {showRaiseTicketModal && (
        <div
          className="fixed inset-0 z-[100] bg-black/50 flex items-center justify-center p-4"
          onClick={() => {
            if (!raisingTicket) setShowRaiseTicketModal(false);
          }}
        >
          <div
            className="bg-white w-full max-w-md rounded-xl shadow-xl overflow-visible"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-center justify-between p-4 border-b">
              <div>
                <h3 className="font-semibold text-gray-800">Raise Ticket</h3>
                <p className="text-xs text-gray-500 mt-1">
                  Choose a department and employee to assign this ticket.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setShowRaiseTicketModal(false)}
                disabled={raisingTicket}
                className="p-2 rounded-lg hover:bg-gray-100"
                aria-label="Close raise ticket dialog"
              >
                <X size={19} />
              </button>
            </div>

            <div className="p-4">
              <label className="mb-4 block">
                <span className="mb-1.5 block text-sm font-medium text-gray-700">
                  Department
                </span>
                <select
                  value={employeeDepartment}
                  onChange={(event) => {
                    setEmployeeDepartment(event.target.value);
                    setSelectedSupportEmployeeId("");
                  }}
                  disabled={employeesLoading || raisingTicket}
                  className="w-full rounded-lg border border-gray-200 px-3 py-2.5 text-sm outline-none focus:border-green-500 focus:ring-2 focus:ring-green-100 disabled:bg-gray-50"
                >
                  <option value="ALL">All departments</option>
                  {employeeDepartments.map((department) => (
                    <option key={department} value={department}>
                      {department}
                    </option>
                  ))}
                </select>
              </label>

              <label className="mb-4 block">
                <span className="mb-1.5 block text-sm font-medium text-gray-700">
                  Employee
                </span>
                <SearchableSelect
                  options={supportEmployeeOptions}
                  value={selectedSupportEmployeeId}
                  onChange={setSelectedSupportEmployeeId}
                  placeholder="Search and select an employee"
                  disabled={employeesLoading || raisingTicket}
                  loading={employeesLoading}
                  loadingText="Loading employees..."
                />
              </label>

              <button
                type="button"
                onClick={() => handleRaiseTicket(selectedSupportEmployeeId)}
                disabled={
                  !selectedSupportEmployeeId || employeesLoading || raisingTicket
                }
                className="w-full rounded-lg bg-blue-600 py-2.5 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {raisingTicket ? "Raising..." : "Assign"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PARTICIPANT ACTION MODAL */}
      {selectedParticipant && (
        <div
          className="fixed inset-0 z-[100] bg-black/50 flex items-center justify-center p-4"
          onClick={() => {
            if (!participantActionLoading) setSelectedParticipant(null);
          }}
        >
          <div
            className="bg-white w-full max-w-sm rounded-xl shadow-xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between p-4 border-b">
              <h3 className="font-semibold text-gray-800">
                Participant Actions
              </h3>

              <button
                type="button"
                onClick={() => setSelectedParticipant(null)}
                disabled={participantActionLoading}
                className="p-2 rounded-lg hover:bg-gray-100"
              >
                <X size={19} />
              </button>
            </div>

            <div className="p-4">
              <div className="flex items-center gap-3 mb-5">
                <div className="w-11 h-11 rounded-full bg-green-100 text-green-700 flex items-center justify-center font-semibold">
                  {selectedParticipant.admin?.name?.charAt(0)?.toUpperCase() ||
                    "A"}
                </div>

                <div>
                  <p className="font-medium text-gray-800">
                    {selectedParticipant.admin?.name || "Admin"}
                  </p>
                  <p className="text-xs text-gray-500">
                    {selectedParticipant.admin?.email || "Group Member"}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleRemoveParticipant}
                disabled={participantActionLoading}
                className="w-full flex items-center justify-center gap-2 border border-red-200 text-red-600 hover:bg-red-50 rounded-lg py-2.5 text-sm font-medium disabled:opacity-50"
              >
                {participantActionLoading
                  ? "Removing..."
                  : "Remove from Conversation"}
              </button>

              <button
                type="button"
                onClick={() => setSelectedParticipant(null)}
                disabled={participantActionLoading}
                className="w-full mt-2 border rounded-lg py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-50"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};


export default SupportChat;
