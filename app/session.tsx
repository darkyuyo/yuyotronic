import { useGameContext } from "@/src/game/GameContext";
import { useRouter } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

function SectionCard({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>{title}</Text>
      <View style={styles.cardContent}>{children}</View>
    </View>
  );
}

export default function SessionScreen() {
  const router = useRouter();
  const {
    session,
    player,
    status,
    error,
    resetError,
    startRound,
    submitQuestion,
    beginPresentation,
    resolveCurrentQuestion,
    goBackToLobby,
    leaveSession,
  } = useGameContext();

  const [questionText, setQuestionText] = useState("");
  const [selectedTargetId, setSelectedTargetId] = useState<string | null>(null);
  const [answerDraft, setAnswerDraft] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);
  const [isStartingRound, setIsStartingRound] = useState(false);
  const [isSubmittingQuestion, setIsSubmittingQuestion] = useState(false);
  const [isPresenting, setIsPresenting] = useState(false);
  const [isResolving, setIsResolving] = useState(false);
  const [isLeaving, setIsLeaving] = useState(false);

  useEffect(() => {
    setLocalError(null);
  }, [session?.id, status]);

  const others = useMemo(() => {
    if (!session || !player) {
      return [];
    }
    return session.players.filter((item) => item.id !== player.id);
  }, [session, player]);

  useEffect(() => {
    if (!session || !player) {
      setSelectedTargetId(null);
      return;
    }
    if (others.length === 0) {
      setSelectedTargetId(null);
      return;
    }
    const exists = others.some((item) => item.id === selectedTargetId);
    if (!selectedTargetId || !exists) {
      setSelectedTargetId(others[0].id);
    }
  }, [others, selectedTargetId, session, player]);

  if (status !== "ready" || !session || !player) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.centeredContainer}>
          <ActivityIndicator size="large" color="#38bdf8" />
          <Text style={styles.helperText}>Conectando con la sesion...</Text>
        </View>
      </SafeAreaView>
    );
  }

  const isAdmin = player.isAdmin;
  const round = session.currentRound;
  const players = session.players;
  const submissions = round ? Object.values(round.submissions) : [];
  const hasSubmitted = !!round?.submissions[player.id];
  const canStartPresentation = submissions.length > 0;

  if (!selectedTargetId && others.length > 0) {
    setSelectedTargetId(others[0].id);
  }

  const handleStartRound = async () => {
    if (isStartingRound) {
      return;
    }
    try {
      setLocalError(null);
      resetError();
      setIsStartingRound(true);
      await startRound(session.id);
      setQuestionText("");
      setAnswerDraft("");
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : "No pudimos iniciar la ronda.");
    } finally {
      setIsStartingRound(false);
    }
  };

  const handleSubmitQuestion = async () => {
    if (!round) {
      setLocalError("La ronda no esta lista");
      return;
    }
    if (!selectedTargetId) {
      setLocalError("Selecciona a alguien");
      return;
    }
    if (!questionText.trim()) {
      setLocalError("Escribe tu pregunta");
      return;
    }
    if (isSubmittingQuestion) {
      return;
    }
    try {
      setLocalError(null);
      resetError();
      setIsSubmittingQuestion(true);
      await submitQuestion({
        sessionId: session.id,
        fromId: player.id,
        toId: selectedTargetId,
        text: questionText,
      });
      setQuestionText("");
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : "No pudimos enviar la pregunta.");
    } finally {
      setIsSubmittingQuestion(false);
    }
  };

  const handleBeginPresentation = async () => {
    if (isPresenting) {
      return;
    }
    try {
      setLocalError(null);
      resetError();
      setIsPresenting(true);
      await beginPresentation(session.id);
      setAnswerDraft("");
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : "No pudimos comenzar la ronda.");
    } finally {
      setIsPresenting(false);
    }
  };

  const handleResolve = async (decision: "answer" | "take") => {
    if (isResolving) {
      return;
    }
    try {
      setLocalError(null);
      resetError();
      setIsResolving(true);
      await resolveCurrentQuestion({
        sessionId: session.id,
        decision,
        answer: decision === "answer" ? answerDraft : undefined,
      });
      setAnswerDraft("");
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : "No pudimos registrar la decision.");
    } finally {
      setIsResolving(false);
    }
  };

  const handleLeaveSession = async () => {
    if (isLeaving) {
      return;
    }
    try {
      setIsLeaving(true);
      await leaveSession();
    } finally {
      router.replace("/");
    }
  };

  const renderLobby = () => (
    <SectionCard title="Jugadores en la sala">
      <View style={styles.playersList}>
        {players.map((item) => (
          <View key={item.id} style={styles.playerRow}>
            <Text style={styles.playerName}>{item.name}</Text>
            {item.isAdmin ? <Text style={styles.badge}>Admin</Text> : null}
          </View>
        ))}
      </View>
      <Text style={styles.helperText}>
        Codigo de acceso: <Text style={styles.highlight}>{session.code}</Text>
      </Text>
      {isAdmin ? (
        <Pressable
          style={[styles.primaryButton, isStartingRound ? styles.buttonDisabled : null]}
          onPress={handleStartRound}
          disabled={isStartingRound}
        >
          <Text style={styles.primaryButtonText}>Iniciar ronda</Text>
        </Pressable>
      ) : (
        <Text style={styles.helperText}>Espera a que el admin inicie.</Text>
      )}
    </SectionCard>
  );

  const renderCollecting = () => (
    <>
      <SectionCard title="Estado de preguntas">
        <Text style={styles.helperText}>
          {submissions.length}/{players.length} preguntas listas.
        </Text>
        <View style={styles.playersList}>
          {players.map((item) => {
            const submitted = !!round?.submissions[item.id];
            return (
              <View key={item.id} style={styles.playerRow}>
                <Text style={styles.playerName}>{item.name}</Text>
                <Text style={submitted ? styles.statusReady : styles.statusPending}>
                  {submitted ? "Listo" : "Pendiente"}
                </Text>
              </View>
            );
          })}
        </View>
      </SectionCard>

      {hasSubmitted ? (
        <SectionCard title="Gracias">
          <Text style={styles.helperText}>
            Tu pregunta esta lista. Espera a que las demas personas terminen.
          </Text>
        </SectionCard>
      ) : (
        <SectionCard title="Escribe tu pregunta">
          {others.length === 0 ? (
            <Text style={styles.helperText}>
              Necesitas al menos otra persona en la sesion.
            </Text>
          ) : (
            <>
              <Text style={styles.label}>Para:</Text>
              <View style={styles.chipsRow}>
                {others.map((item) => {
                  const isSelected = selectedTargetId === item.id;
                  return (
                    <Pressable
                      key={item.id}
                      onPress={() => setSelectedTargetId(item.id)}
                      style={[
                        styles.chip,
                        isSelected ? styles.chipSelected : null,
                      ]}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          isSelected ? styles.chipTextSelected : null,
                        ]}
                      >
                        {item.name}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
              <Text style={styles.label}>Pregunta</Text>
              <TextInput
                style={[styles.input, styles.questionInput]}
                multiline
                placeholder="Escribe algo divertido..."
                value={questionText}
                onChangeText={(value) => {
                  setLocalError(null);
                  resetError();
                  setQuestionText(value);
                }}
              />
              <Pressable
                style={[styles.primaryButton, isSubmittingQuestion ? styles.buttonDisabled : null]}
                onPress={handleSubmitQuestion}
                disabled={isSubmittingQuestion}
              >
                <Text style={styles.primaryButtonText}>Enviar pregunta</Text>
              </Pressable>
            </>
          )}
        </SectionCard>
      )}

      {isAdmin ? (
        <SectionCard title="Control de ronda">
          <Text style={styles.helperText}>
            Inicia cuando todas las preguntas esten listas. Puedes hacerlo antes si quieres.
          </Text>
          <Pressable
            disabled={!canStartPresentation || isPresenting}
            onPress={handleBeginPresentation}
            style={[
              styles.primaryButton,
              (!canStartPresentation || isPresenting) ? styles.buttonDisabled : null,
            ]}
          >
            <Text style={styles.primaryButtonText}>Comenzar ronda</Text>
          </Pressable>
          {!canStartPresentation ? (
            <Text style={styles.helperText}>Necesitas al menos una pregunta.</Text>
          ) : null}
        </SectionCard>
      ) : null}
    </>
  );

  const renderPresenting = () => {
    if (!round || round.currentIndex < 0) {
      return (
        <SectionCard title="Esperando">
          <Text style={styles.helperText}>No hay preguntas listas.</Text>
        </SectionCard>
      );
    }
    const activeQuestion = round.queue[round.currentIndex];
    const targetPlayer = players.find((item) => item.id === activeQuestion.toId);
    const author = players.find((item) => item.id === activeQuestion.fromId);
    const isTarget = targetPlayer?.id === player.id;
    const progressText = `${round.currentIndex + 1}/${round.queue.length}`;

    return (
      <>
        <SectionCard title={`Pregunta ${progressText}`}>
          <Text style={styles.helperText}>Para {targetPlayer?.name ?? "???"}</Text>
          <Text style={styles.questionText}>{activeQuestion.text}</Text>
          <Text style={styles.helperMuted}>Autor oculto</Text>
        </SectionCard>
        {isTarget ? (
          <SectionCard title="Tu decision">
            <Text style={styles.helperText}>
              Puedes responder o tomar la penalizacion.
            </Text>
            <Text style={styles.label}>Respuesta</Text>
            <TextInput
              style={[styles.input, styles.questionInput]}
              multiline
              placeholder="Escribe tu respuesta (opcional)"
              value={answerDraft}
              onChangeText={(value) => {
                setLocalError(null);
                resetError();
                setAnswerDraft(value);
              }}
            />
            <View style={styles.actionsRow}>
              <Pressable
                style={[styles.primaryButton, isResolving ? styles.buttonDisabled : null]}
                onPress={() => handleResolve("answer")}
                disabled={isResolving}
              >
                <Text style={styles.primaryButtonText}>Responder</Text>
              </Pressable>
              <Pressable
                style={[styles.secondaryButton, isResolving ? styles.buttonDisabled : null]}
                onPress={() => handleResolve("take")}
                disabled={isResolving}
              >
                <Text style={styles.secondaryButtonText}>Tomar</Text>
              </Pressable>
            </View>
          </SectionCard>
        ) : (
          <SectionCard title="Esperando respuesta">
            <Text style={styles.helperText}>
              {targetPlayer?.name ?? "La persona"} esta decidiendo.
            </Text>
          </SectionCard>
        )}
        {author?.id === player.id && !isTarget ? (
          <SectionCard title="Tu pregunta">
            <Text style={styles.helperText}>
              Espera a que se resuelva para saber que paso.
            </Text>
          </SectionCard>
        ) : null}
      </>
    );
  };

  const renderSummary = () => {
    const summary = session.lastCompletedRound;
    if (!summary) {
      return (
        <SectionCard title="Ronda terminada">
          <Text style={styles.helperText}>
            Sin resultados para mostrar.
          </Text>
        </SectionCard>
      );
    }
    return (
      <>
        <SectionCard title="Resultados de la ronda">
          {summary.questions.map((item) => {
            const target = players.find((p) => p.id === item.toId);
            const decisionText =
              item.decision === "answer"
                ? `Respondio${item.answer ? `: ${item.answer}` : ""}`
                : "Tomo la penalizacion";
            return (
              <View key={item.id} style={styles.summaryRow}>
                <Text style={styles.summaryTarget}>Para {target?.name}</Text>
                <Text style={styles.summaryQuestion}>{item.text}</Text>
                <Text style={styles.summaryDecision}>{decisionText}</Text>
              </View>
            );
          })}
        </SectionCard>
        {isAdmin ? (
          <SectionCard title="Nueva ronda">
            <Pressable
              style={styles.primaryButton}
              onPress={() => goBackToLobby(session.id)}
            >
              <Text style={styles.primaryButtonText}>Volver al lobby</Text>
            </Pressable>
          </SectionCard>
        ) : (
          <SectionCard title="Espera">
            <Text style={styles.helperText}>El admin decidira que sigue.</Text>
          </SectionCard>
        )}
      </>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.screen}>
        <Text style={styles.screenTitle}>Sesion {session.code}</Text>
        <Text style={styles.screenSubtitle}>
          Estas jugando como {player.name}
        </Text>

        {session.phase === "lobby" && renderLobby()}
        {session.phase === "collecting" && renderCollecting()}
        {session.phase === "presenting" && renderPresenting()}
        {session.phase === "summary" && renderSummary()}
        {localError || error ? (
          <Text style={styles.errorText}>{localError ?? error}</Text>
        ) : null}
        <Pressable
          style={styles.linkButton}
          onPress={handleLeaveSession}
        >
          <Text style={styles.linkButtonText}>Salir</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: "#0f172a",
  },
  screen: {
    padding: 24,
    gap: 16,
  },
  screenTitle: {
    color: "#38bdf8",
    fontSize: 20,
    fontWeight: "600",
  },
  screenSubtitle: {
    color: "#cbd5f5",
    fontSize: 16,
  },
  centeredContainer: {
    flex: 1,
    backgroundColor: "#0f172a",
    alignItems: "center",
    justifyContent: "center",
    gap: 16,
  },
  emptyTitle: {
    color: "#f8fafc",
    fontSize: 18,
  },
  card: {
    backgroundColor: "#1e293b",
    borderRadius: 16,
    padding: 16,
    gap: 12,
  },
  cardTitle: {
    color: "#f8fafc",
    fontWeight: "600",
    fontSize: 18,
  },
  cardContent: {
    gap: 12,
  },
  playersList: {
    gap: 8,
  },
  playerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: "#0f172a",
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  playerName: {
    color: "#f8fafc",
    fontSize: 16,
  },
  badge: {
    color: "#38bdf8",
    fontWeight: "600",
  },
  helperText: {
    color: "#cbd5f5",
  },
  helperMuted: {
    color: "#94a3b8",
    fontSize: 12,
  },
  highlight: {
    color: "#fbbf24",
    fontWeight: "700",
  },
  statusReady: {
    color: "#4ade80",
    fontWeight: "600",
  },
  statusPending: {
    color: "#facc15",
    fontWeight: "600",
  },
  label: {
    color: "#cbd5f5",
    fontSize: 14,
  },
  input: {
    backgroundColor: "#0f172a",
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: "#f8fafc",
  },
  questionInput: {
    minHeight: 80,
    textAlignVertical: "top",
  },
  chipsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  chip: {
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: "#38bdf8",
  },
  chipSelected: {
    backgroundColor: "#38bdf8",
  },
  chipText: {
    color: "#38bdf8",
  },
  chipTextSelected: {
    color: "#0f172a",
    fontWeight: "700",
  },
  questionText: {
    color: "#f8fafc",
    fontSize: 20,
    lineHeight: 28,
    fontWeight: "600",
  },
  actionsRow: {
    flexDirection: "row",
    gap: 12,
  },
  summaryRow: {
    backgroundColor: "#0f172a",
    borderRadius: 12,
    padding: 14,
    gap: 6,
  },
  summaryTarget: {
    color: "#38bdf8",
    fontWeight: "600",
  },
  summaryQuestion: {
    color: "#f8fafc",
  },
  summaryDecision: {
    color: "#cbd5f5",
    fontStyle: "italic",
  },
  primaryButton: {
    backgroundColor: "#38bdf8",
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center",
  },
  primaryButtonText: {
    color: "#0f172a",
    fontSize: 16,
    fontWeight: "600",
  },
  secondaryButton: {
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#f8fafc",
    flex: 1,
  },
  secondaryButtonText: {
    color: "#f8fafc",
    fontSize: 16,
    fontWeight: "600",
  },
  buttonDisabled: {
    opacity: 0.5,
  },
  errorText: {
    color: "#f87171",
    textAlign: "center",
  },
  linkButton: {
    paddingVertical: 12,
    alignItems: "center",
  },
  linkButtonText: {
    color: "#94a3b8",
    textDecorationLine: "underline",
  },
});












