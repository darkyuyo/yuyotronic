import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";
import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useRef,
    useState,
    type ReactNode,
} from "react";
import { Platform } from "react-native";
import { io, type Socket } from "socket.io-client";

import type {
    BeginPresentationRequest,
    CreateSessionRequest,
    GoBackToLobbyRequest,
    JoinSessionRequest,
    LeaveSessionRequest,
    ResolveQuestionRequest,
    Session,
    SessionResponse,
    SessionSummaryResponse,
    SessionWithPlayer,
    StartRoundRequest,
    SubmitQuestionRequest,
} from "@/shared/game-types";

const STORAGE_SESSION_ID = "@yuyotronic/sessionId";
const STORAGE_PLAYER_ID = "@yuyotronic/playerId";

function getApiUrl() {
  const extra = (Constants.expoConfig?.extra ?? {}) as { apiUrl?: string };
  if (extra.apiUrl) {
    return extra.apiUrl;
  }
  if (process.env.EXPO_PUBLIC_API_URL) {
    return process.env.EXPO_PUBLIC_API_URL;
  }
  if (__DEV__) {
    if (Platform.OS === "android") {
      return "http://10.0.2.2:3333";
    }
    return "http://localhost:3333";
  }
  return "http://localhost:3333";
}

const API_URL = getApiUrl();

function buildError(error: unknown, fallback: string) {
  if (error instanceof Error) {
    return error.message || fallback;
  }
  if (typeof error === "string") {
    return error;
  }
  return fallback;
}

async function persistIdentity(sessionId: string, playerId: string) {
  await AsyncStorage.multiSet([
    [STORAGE_SESSION_ID, sessionId],
    [STORAGE_PLAYER_ID, playerId],
  ]);
}

async function clearIdentity() {
  await AsyncStorage.multiRemove([STORAGE_SESSION_ID, STORAGE_PLAYER_ID]);
}

type GameStatus = "idle" | "connecting" | "ready" | "error";

type SubmitQuestionPayload = {
  sessionId: string;
  fromId: string;
  toId: string;
  text: string;
};

type ResolveQuestionPayload = {
  sessionId: string;
  decision: "answer" | "take";
  answer?: string;
};

type GameContextValue = {
  status: GameStatus;
  error: string | null;
  session: Session | null;
  player: Session["players"][number] | null;
  sessions: Session[];
  activeSessionId: string | null;
  activePlayerId: string | null;
  createSession: (name: string) => Promise<void>;
  joinSession: (code: string, name: string) => Promise<void>;
  startRound: (sessionId: string) => Promise<void>;
  submitQuestion: (payload: SubmitQuestionPayload) => Promise<void>;
  beginPresentation: (sessionId: string) => Promise<void>;
  resolveCurrentQuestion: (payload: ResolveQuestionPayload) => Promise<void>;
  goBackToLobby: (sessionId: string) => Promise<void>;
  leaveSession: () => Promise<void>;
  resetError: () => void;
};

const GameContext = createContext<GameContextValue | undefined>(undefined);

export function GameProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [playerId, setPlayerId] = useState<string | null>(null);
  const [status, setStatus] = useState<GameStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  const socketRef = useRef<Socket | null>(null);

  const player = useMemo(() => {
    if (!session || !playerId) {
      return null;
    }
    return session.players.find((item) => item.id === playerId) ?? null;
  }, [session, playerId]);

  const sessions = useMemo(() => (session ? [session] : []), [session]);
  const activeSessionId = session?.id ?? null;
  const activePlayerId = player?.id ?? null;

  const resetError = useCallback(() => {
    setError(null);
  }, []);

  const disconnectSocket = useCallback(() => {
    if (socketRef.current) {
      socketRef.current.removeAllListeners();
      socketRef.current.disconnect();
      socketRef.current = null;
    }
  }, []);

  const handleSessionUpdate = useCallback((next: Session) => {
    setSession(next);
    setStatus("ready");
  }, []);

  const handleSessionDeleted = useCallback(async () => {
    await clearIdentity();
    disconnectSocket();
    setSession(null);
    setPlayerId(null);
    setStatus("idle");
    setError("La sesion se ha cerrado.");
  }, [disconnectSocket]);

  const connectSocket = useCallback(
    (nextSessionId: string, targetPlayerId: string) => {
      if (!nextSessionId || !targetPlayerId) {
        return;
      }
      disconnectSocket();
      const socket = io(API_URL, {
        transports: ["websocket"],
        query: {
          sessionId: nextSessionId,
          playerId: targetPlayerId,
        },
      });
      socketRef.current = socket;

      socket.on("connect", () => {
        setStatus("ready");
      });

      socket.on("session:update", handleSessionUpdate);
      socket.on("session:deleted", handleSessionDeleted);
      socket.on("session:error", (message: string) => {
        setError(message);
      });
      socket.on("disconnect", (reason) => {
        if (reason === "io client disconnect") {
          return;
        }
        if (!socketRef.current) {
          return;
        }
        setStatus((current) => (current === "idle" ? current : "connecting"));
      });
    },
    [disconnectSocket, handleSessionDeleted, handleSessionUpdate]
  );

  useEffect(() => {
    let isMounted = true;

    const restoreSession = async () => {
      try {
        const [[, storedSessionId], [, storedPlayerId]] = await AsyncStorage.multiGet([
          STORAGE_SESSION_ID,
          STORAGE_PLAYER_ID,
        ]);

        if (!storedSessionId || !storedPlayerId) {
          if (isMounted) {
            setStatus("idle");
          }
          return;
        }

        if (isMounted) {
          setStatus("connecting");
        }

        const response = await fetch(
          `${API_URL}/sessions/${storedSessionId}?playerId=${storedPlayerId}`
        );
        if (!response.ok) {
          throw new Error("No pudimos restaurar la sesion");
        }
        const data = (await response.json()) as SessionSummaryResponse;
        if (!data.session.players.some((item) => item.id === storedPlayerId)) {
          throw new Error("No encontramos tu jugador en la sesion");
        }

        if (isMounted) {
          setSession(data.session);
          setPlayerId(storedPlayerId);
          setStatus("ready");
          connectSocket(data.session.id, storedPlayerId);
        }
      } catch (restoreError) {
        if (!isMounted) {
          return;
        }
        await clearIdentity();
        setSession(null);
        setPlayerId(null);
        setStatus("idle");
        setError(buildError(restoreError, "Ocurrio un error al reconectar."));
      }
    };

    restoreSession();

    return () => {
      isMounted = false;
      disconnectSocket();
    };
  }, [connectSocket, disconnectSocket]);

  const request = useCallback(
    async <T,>(path: string, options: RequestInit = {}): Promise<T> => {
      try {
        const response = await fetch(`${API_URL}${path}`, {
          headers: {
            "Content-Type": "application/json",
            ...(options.headers ?? {}),
          },
          ...options,
        });

        const hasBody = response.headers.get("content-length") !== "0";
        const data = hasBody ? await response.json() : undefined;

        if (!response.ok) {
          const message = data?.error ?? `Error ${response.status}`;
          throw new Error(message);
        }

        return data as T;
      } catch (fetchError) {
        const message = buildError(fetchError, "Error de comunicacion con el servidor.");
        setError(message);
        setStatus("error");
        throw new Error(message);
      }
    },
    []
  );

  const createSession = useCallback<GameContextValue["createSession"]>(
    async (name) => {
      const trimmedName = name.trim();
      if (!trimmedName) {
        throw new Error("Necesitas un nombre para crear la sesion.");
      }
      setError(null);
      setStatus("connecting");
      const payload: CreateSessionRequest = { name: trimmedName };
      const data = await request<SessionWithPlayer>("/sessions", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      setSession(data.session);
      setPlayerId(data.player.id);
      await persistIdentity(data.session.id, data.player.id);
      connectSocket(data.session.id, data.player.id);
      setStatus("ready");
    },
    [connectSocket, request]
  );

  const joinSession = useCallback<GameContextValue["joinSession"]>(
    async (code, name) => {
      const trimmedName = name.trim();
      if (!trimmedName) {
        throw new Error("Necesitas un nombre para unirte.");
      }
      const normalizedCode = code.trim().toUpperCase();
      if (!normalizedCode) {
        throw new Error("Ingresa el codigo de acceso.");
      }
      setError(null);
      setStatus("connecting");
      const payload: JoinSessionRequest = {
        code: normalizedCode,
        name: trimmedName,
      };
      const data = await request<SessionWithPlayer>("/sessions/join", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      setSession(data.session);
      setPlayerId(data.player.id);
      await persistIdentity(data.session.id, data.player.id);
      connectSocket(data.session.id, data.player.id);
      setStatus("ready");
    },
    [connectSocket, request]
  );

  const startRound = useCallback<GameContextValue["startRound"]>(
    async (sessionId) => {
      if (!session || !player) {
        throw new Error("No hay una sesion activa.");
      }
      const payload: StartRoundRequest = {
        playerId: player.id,
      };
      const data = await request<SessionResponse>(`/sessions/${sessionId}/start-round`, {
        method: "POST",
        body: JSON.stringify(payload),
      });
      setSession(data.session);
    },
    [player, request, session]
  );

  const submitQuestion = useCallback<GameContextValue["submitQuestion"]>(
    async ({ sessionId, fromId, toId, text }) => {
      if (!session || !player) {
        throw new Error("No hay una sesion activa.");
      }
      if (fromId !== player.id) {
        throw new Error("No puedes enviar preguntas en nombre de otra persona.");
      }
      const payload: SubmitQuestionRequest = {
        playerId: fromId,
        toId,
        text,
      };
      const data = await request<SessionResponse>(`/sessions/${sessionId}/questions`, {
        method: "POST",
        body: JSON.stringify(payload),
      });
      setSession(data.session);
    },
    [player, request, session]
  );

  const beginPresentation = useCallback<GameContextValue["beginPresentation"]>(
    async (sessionId) => {
      if (!session || !player) {
        throw new Error("No hay una sesion activa.");
      }
      const payload: BeginPresentationRequest = {
        playerId: player.id,
      };
      const data = await request<SessionResponse>(`/sessions/${sessionId}/presentation`, {
        method: "POST",
        body: JSON.stringify(payload),
      });
      setSession(data.session);
    },
    [player, request, session]
  );

  const resolveCurrentQuestion = useCallback<GameContextValue["resolveCurrentQuestion"]>(
    async ({ sessionId, decision, answer }) => {
      if (!session || !player) {
        throw new Error("No hay una sesion activa.");
      }
      const payload: ResolveQuestionRequest = {
        playerId: player.id,
        decision,
        answer,
      };
      const data = await request<SessionResponse>(`/sessions/${sessionId}/resolve`, {
        method: "POST",
        body: JSON.stringify(payload),
      });
      setSession(data.session);
    },
    [player, request, session]
  );

  const goBackToLobby = useCallback<GameContextValue["goBackToLobby"]>(
    async (sessionId) => {
      if (!session || !player) {
        throw new Error("No hay una sesion activa.");
      }
      const payload: GoBackToLobbyRequest = {
        playerId: player.id,
      };
      const data = await request<SessionResponse>(`/sessions/${sessionId}/back-to-lobby`, {
        method: "POST",
        body: JSON.stringify(payload),
      });
      setSession(data.session);
    },
    [player, request, session]
  );

  const leaveSession = useCallback<GameContextValue["leaveSession"]>(async () => {
    if (!session || !player) {
      return;
    }
    const payload: LeaveSessionRequest = {
      playerId: player.id,
    };
    try {
      await request(`/sessions/${session.id}/leave`, {
        method: "POST",
        body: JSON.stringify(payload),
      });
    } finally {
      await clearIdentity();
      disconnectSocket();
      setSession(null);
      setPlayerId(null);
      setStatus("idle");
    }
  }, [disconnectSocket, player, request, session]);

  const value = useMemo<GameContextValue>(
    () => ({
      status,
      error,
      session,
      player,
      sessions,
      activeSessionId,
      activePlayerId,
      createSession,
      joinSession,
      startRound,
      submitQuestion,
      beginPresentation,
      resolveCurrentQuestion,
      goBackToLobby,
      leaveSession,
      resetError,
    }),
    [
      status,
      error,
      session,
      player,
      sessions,
      activeSessionId,
      activePlayerId,
      createSession,
      joinSession,
      startRound,
      submitQuestion,
      beginPresentation,
      resolveCurrentQuestion,
      goBackToLobby,
      leaveSession,
      resetError,
    ]
  );

  return <GameContext.Provider value={value}>{children}</GameContext.Provider>;
}

export function useGameContext() {
  const context = useContext(GameContext);
  if (!context) {
    throw new Error("useGameContext debe usarse dentro de GameProvider");
  }
  return context;
}

export function useActiveSession() {
  const { session, player, status } = useGameContext();
  if (status !== "ready") {
    throw new Error("La sesion aun se esta cargando");
  }
  if (!session || !player) {
    throw new Error("No hay una sesion activa");
  }
  return { session, player };
}
