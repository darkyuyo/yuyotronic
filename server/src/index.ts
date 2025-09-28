import http from "node:http";

import cors from "cors";
import express, { type Request, type Response } from "express";
import { Server, type Socket } from "socket.io";
import { z } from "zod";

import {
    type GoBackToLobbyRequest,
    type LeaveSessionRequest,
    type Session,
    type SessionResponse,
    type SessionSummaryResponse
} from "@/shared/game-types";

import { GameStore } from "./store";

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: "*",
  },
});

app.use(cors({ origin: "*" }));
app.use(express.json());

const store = new GameStore();

function emitSessionUpdate(session: Session) {
  io.to(session.id).emit("session:update", session);
}

function emitSessionDeleted(sessionId: string) {
  io.to(sessionId).emit("session:deleted");
}

function buildError(message: string) {
  return { error: message };
}

const createSessionSchema = z.object({
  name: z.string(),
});

const joinSessionSchema = z.object({
  code: z.string(),
  name: z.string(),
});

const playerActionSchema = z.object({
  playerId: z.string().min(1),
});

const submitQuestionSchema = playerActionSchema.extend({
  toId: z.string().min(1),
  text: z.string().min(1),
});

const resolveSchema = playerActionSchema.extend({
  decision: z.enum(["answer", "take"]),
  answer: z.string().optional(),
});

function mapSessionSummary(session: Session, playerId: string): SessionSummaryResponse {
  const player = session.players.find((item) => item.id === playerId);
  if (!player) {
    throw new Error("No encontramos tu jugador en la sesion");
  }
  return { session, player };
}

app.post("/sessions", (request: Request, response: Response) => {
  try {
    const body = createSessionSchema.parse(request.body);
    const result = store.createSession(body.name);
    response.status(201).json(result);
  } catch (error) {
    response.status(400).json(buildError(error instanceof Error ? error.message : "Error al crear sesion"));
  }
});

app.post("/sessions/join", (request: Request, response: Response) => {
  try {
    const body = joinSessionSchema.parse(request.body);
    const result = store.joinSession(body.code, body.name);
    emitSessionUpdate(result.session);
    response.status(200).json(result);
  } catch (error) {
    response.status(400).json(buildError(error instanceof Error ? error.message : "Error al unirse a la sesion"));
  }
});

app.get("/sessions/:sessionId", (request: Request, response: Response) => {
  try {
    const sessionId = request.params.sessionId;
    const playerId = z.string().min(1).parse(request.query.playerId);
    const session = store.requireSession(sessionId);
    const summary = mapSessionSummary(session, playerId);
    response.status(200).json(summary);
  } catch (error) {
    response.status(404).json(buildError(error instanceof Error ? error.message : "No encontramos la sesion"));
  }
});

app.post("/sessions/:sessionId/start-round", (request: Request, response: Response) => {
  try {
    const sessionId = request.params.sessionId;
    const body = playerActionSchema.parse(request.body);
  const session = store.startRound(sessionId, body);
  emitSessionUpdate(session);
  const payload: SessionResponse = { session };
  response.status(200).json(payload);
  } catch (error) {
    response.status(400).json(buildError(error instanceof Error ? error.message : "No pudimos iniciar la ronda"));
  }
});

app.post("/sessions/:sessionId/questions", (request: Request, response: Response) => {
  try {
    const sessionId = request.params.sessionId;
    const body = submitQuestionSchema.parse(request.body);
  const session = store.submitQuestion(sessionId, body);
  emitSessionUpdate(session);
  const payload: SessionResponse = { session };
  response.status(200).json(payload);
  } catch (error) {
    response.status(400).json(buildError(error instanceof Error ? error.message : "No pudimos registrar la pregunta"));
  }
});

app.post("/sessions/:sessionId/presentation", (request: Request, response: Response) => {
  try {
    const sessionId = request.params.sessionId;
    const body = playerActionSchema.parse(request.body);
  const session = store.beginPresentation(sessionId, body);
  emitSessionUpdate(session);
  const payload: SessionResponse = { session };
  response.status(200).json(payload);
  } catch (error) {
    response.status(400).json(buildError(error instanceof Error ? error.message : "No pudimos iniciar la presentacion"));
  }
});

app.post("/sessions/:sessionId/resolve", (request: Request, response: Response) => {
  try {
    const sessionId = request.params.sessionId;
    const body = resolveSchema.parse(request.body);
  const session = store.resolveCurrentQuestion(sessionId, body);
  emitSessionUpdate(session);
  const payload: SessionResponse = { session };
  response.status(200).json(payload);
  } catch (error) {
    response.status(400).json(buildError(error instanceof Error ? error.message : "No pudimos registrar la decision"));
  }
});

app.post("/sessions/:sessionId/back-to-lobby", (request: Request, response: Response) => {
  try {
    const sessionId = request.params.sessionId;
    const body: GoBackToLobbyRequest = playerActionSchema.parse(request.body);
  const session = store.goBackToLobby(sessionId, body);
  emitSessionUpdate(session);
  const payload: SessionResponse = { session };
  response.status(200).json(payload);
  } catch (error) {
    response.status(400).json(buildError(error instanceof Error ? error.message : "No pudimos volver al lobby"));
  }
});

app.post("/sessions/:sessionId/leave", (request: Request, response: Response) => {
  try {
    const sessionId = request.params.sessionId;
    const body: LeaveSessionRequest = playerActionSchema.parse(request.body);
    const result = store.leaveSession(sessionId, body);
    if (result.session) {
      emitSessionUpdate(result.session);
    } else if (result.removed) {
      emitSessionDeleted(sessionId);
    }
    response.status(200).json({ ok: true });
  } catch (error) {
    response.status(400).json(buildError(error instanceof Error ? error.message : "No pudimos salir de la sesion"));
  }
});

io.on("connection", (socket: Socket) => {
  const sessionId = socket.handshake.query.sessionId;
  const playerId = socket.handshake.query.playerId;

  if (typeof sessionId !== "string" || typeof playerId !== "string") {
    socket.emit("session:error", "Credenciales invalidas");
    socket.disconnect(true);
    return;
  }

  const session = store.getSession(sessionId);
  if (!session) {
    socket.emit("session:deleted");
    socket.disconnect(true);
    return;
  }

  const exists = session.players.some((player) => player.id === playerId);
  if (!exists) {
    socket.emit("session:error", "No encontramos tu jugador en la sesion");
    socket.disconnect(true);
    return;
  }

  socket.join(sessionId);
  socket.emit("session:update", session);
});

const PORT = Number(process.env.PORT ?? 3333);

server.listen(PORT, () => {
  console.log(`🚀 Yuyotronic backend listo en http://localhost:${PORT}`);
});
