import crypto from "node:crypto";

import {
    type BeginPresentationRequest,
    type CompletedRound,
    type GoBackToLobbyRequest,
    type LeaveSessionRequest,
    type PresentedQuestion,
    type QuestionSubmission,
    type ResolveQuestionRequest,
    type Session,
    type SessionWithPlayer,
    type StartRoundRequest,
    type SubmitQuestionRequest,
} from "@/shared/game-types";

function generateId() {
  return crypto.randomUUID();
}

function generateAccessCode(existing: Set<string>) {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  do {
    code = Array.from({ length: 5 }, () => {
      const index = Math.floor(Math.random() * alphabet.length);
      return alphabet[index];
    }).join("");
  } while (existing.has(code));
  return code;
}

export class GameStore {
  #sessions = new Map<string, Session>();

  createSession(name: string): SessionWithPlayer {
    const trimmedName = name.trim();
    if (!trimmedName) {
      throw new Error("Necesitas un nombre para crear la sesion.");
    }

    const sessionId = generateId();
    const playerId = generateId();
    const player = {
      id: playerId,
      name: trimmedName,
      isAdmin: true,
      joinedAt: Date.now(),
    };

    const codes = new Set(Array.from(this.#sessions.values()).map((item) => item.code));
    const session: Session = {
      id: sessionId,
      code: generateAccessCode(codes),
      createdAt: Date.now(),
      players: [player],
      phase: "lobby",
      currentRound: null,
      lastCompletedRound: null,
    };

    this.#sessions.set(sessionId, session);

    return { session, player };
  }

  joinSession(code: string, name: string): SessionWithPlayer {
    const trimmedName = name.trim();
    if (!trimmedName) {
      throw new Error("Necesitas un nombre para unirte.");
    }
    const normalizedCode = code.trim().toUpperCase();
    if (!normalizedCode) {
      throw new Error("Ingresa el codigo de acceso.");
    }

    const session = Array.from(this.#sessions.values()).find((item) => item.code === normalizedCode);
    if (!session) {
      throw new Error("No encontramos una sesion con ese codigo.");
    }

    if (session.players.some((existing) => existing.name.toLowerCase() === trimmedName.toLowerCase())) {
      throw new Error("Ya hay alguien con ese nombre en la sesion.");
    }

    const player = {
      id: generateId(),
      name: trimmedName,
      isAdmin: false,
      joinedAt: Date.now(),
    };

    const updated: Session = {
      ...session,
      players: [...session.players, player],
    };

    this.#sessions.set(session.id, updated);

    return { session: updated, player };
  }

  getSession(sessionId: string) {
    return this.#sessions.get(sessionId);
  }

  requireSession(sessionId: string) {
    const session = this.getSession(sessionId);
    if (!session) {
      throw new Error("La sesion no existe.");
    }
    return session;
  }

  startRound(sessionId: string, payload: StartRoundRequest) {
    const session = this.requireSession(sessionId);
    const admin = session.players.find((player) => player.id === payload.playerId);
    if (!admin || !admin.isAdmin) {
      throw new Error("Solo la persona administradora puede iniciar la ronda.");
    }
    if (session.phase !== "lobby" && session.phase !== "summary") {
      return session;
    }

    const round = {
      id: generateId(),
      submissions: {} as Record<string, QuestionSubmission>,
      queue: [] as PresentedQuestion[],
      currentIndex: -1,
      startedAt: Date.now(),
    };

    const updated: Session = {
      ...session,
      phase: "collecting",
      currentRound: round,
      lastCompletedRound: session.phase === "summary" ? session.lastCompletedRound : null,
    };

    this.#sessions.set(session.id, updated);
    return updated;
  }

  submitQuestion(sessionId: string, payload: SubmitQuestionRequest) {
    const session = this.requireSession(sessionId);
    if (session.phase !== "collecting" || !session.currentRound) {
      throw new Error("La ronda no esta lista para recibir preguntas.");
    }
    const author = session.players.find((player) => player.id === payload.playerId);
    if (!author) {
      throw new Error("No encontramos a la persona que envia la pregunta.");
    }
    const target = session.players.find((player) => player.id === payload.toId);
    if (!target) {
      throw new Error("La persona objetivo no existe en la sesion.");
    }
    const text = payload.text.trim();
    if (!text) {
      throw new Error("La pregunta no puede estar vacia.");
    }

    const submission: QuestionSubmission = {
      id: generateId(),
      fromId: payload.playerId,
      toId: payload.toId,
      text,
      createdAt: Date.now(),
    };

    const updated: Session = {
      ...session,
      currentRound: {
        ...session.currentRound,
        submissions: {
          ...session.currentRound.submissions,
          [payload.playerId]: submission,
        },
      },
    };

    this.#sessions.set(session.id, updated);
    return updated;
  }

  beginPresentation(sessionId: string, payload: BeginPresentationRequest) {
    const session = this.requireSession(sessionId);
    const admin = session.players.find((player) => player.id === payload.playerId);
    if (!admin || !admin.isAdmin) {
      throw new Error("Solo la persona administradora puede comenzar la ronda.");
    }
    if (session.phase !== "collecting" || !session.currentRound) {
      throw new Error("No hay preguntas para presentar.");
    }

    const submissions = Object.values(session.currentRound.submissions);
    if (!submissions.length) {
      throw new Error("Necesitas al menos una pregunta.");
    }

    const queue = submissions
      .slice()
      .sort((a, b) => a.createdAt - b.createdAt)
      .map((item) => ({ ...item }));

    const updated: Session = {
      ...session,
      phase: "presenting",
      currentRound: {
        ...session.currentRound,
        queue,
        currentIndex: queue.length ? 0 : -1,
      },
    };

    this.#sessions.set(session.id, updated);
    return updated;
  }

  resolveCurrentQuestion(sessionId: string, payload: ResolveQuestionRequest) {
    const session = this.requireSession(sessionId);
    if (session.phase !== "presenting" || !session.currentRound) {
      throw new Error("La ronda no esta en curso.");
    }
    const { currentRound } = session;
    const currentQuestion =
      currentRound.currentIndex >= 0 ? currentRound.queue[currentRound.currentIndex] : null;

    if (!currentQuestion) {
      throw new Error("No hay preguntas pendientes.");
    }

    if (currentQuestion.toId !== payload.playerId) {
      throw new Error("Solo la persona objetivo puede decidir.");
    }

    const updatedQuestion: PresentedQuestion = {
      ...currentQuestion,
      decision: payload.decision,
      answer: payload.decision === "answer" ? payload.answer?.trim() || undefined : undefined,
      resolvedAt: Date.now(),
    };

    const queue = currentRound.queue.map((item, index) =>
      index === currentRound.currentIndex ? updatedQuestion : item
    );
    const hasNext = currentRound.currentIndex + 1 < queue.length;

    if (hasNext) {
      const updated: Session = {
        ...session,
        currentRound: {
          ...currentRound,
          queue,
          currentIndex: currentRound.currentIndex + 1,
        },
      };
      this.#sessions.set(session.id, updated);
      return updated;
    }

    const completedRound: CompletedRound = {
      id: currentRound.id,
      questions: queue,
      completedAt: Date.now(),
    };

    const updated: Session = {
      ...session,
      phase: "summary",
      currentRound: null,
      lastCompletedRound: completedRound,
    };

    this.#sessions.set(session.id, updated);
    return updated;
  }

  goBackToLobby(sessionId: string, payload: GoBackToLobbyRequest) {
    const session = this.requireSession(sessionId);
    const admin = session.players.find((player) => player.id === payload.playerId);
    if (!admin || !admin.isAdmin) {
      throw new Error("Solo la persona administradora puede reiniciar la ronda.");
    }
    if (session.phase !== "summary") {
      throw new Error("Debes terminar la ronda antes de volver al lobby.");
    }

    const updated: Session = {
      ...session,
      phase: "lobby",
      currentRound: null,
    };

    this.#sessions.set(session.id, updated);
    return updated;
  }

  leaveSession(sessionId: string, payload: LeaveSessionRequest) {
    const session = this.requireSession(sessionId);
    const playerIndex = session.players.findIndex((player) => player.id === payload.playerId);
    if (playerIndex < 0) {
      return { removed: false } as const;
    }

    const remainingPlayers = session.players.filter((player) => player.id !== payload.playerId);
    if (!remainingPlayers.length) {
      this.#sessions.delete(sessionId);
      return { removed: true } as const;
    }

    const nextPlayers = remainingPlayers.map((player, index) =>
      index === 0 ? { ...player, isAdmin: player.isAdmin || session.players[playerIndex].isAdmin } : player
    );

    const updated: Session = {
      ...session,
      players: nextPlayers,
    };

    this.#sessions.set(sessionId, updated);
    return { removed: true, session: updated } as const;
  }
}
