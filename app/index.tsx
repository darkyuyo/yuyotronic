import { useRouter } from "expo-router";
import { useState, type ReactNode } from "react";
import { Pressable, SafeAreaView, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";

import { useGameContext } from "@/src/game/GameContext";

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>{title}</Text>
      <View style={styles.cardContent}>{children}</View>
    </View>
  );
}

export default function HomeScreen() {
  const router = useRouter();
  const { createSession, joinSession, sessions, status, error, resetError } = useGameContext();

  const [adminName, setAdminName] = useState("");
  const [playerName, setPlayerName] = useState("");
  const [accessCode, setAccessCode] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [isJoining, setIsJoining] = useState(false);

  const canCreate = adminName.trim().length > 0;
  const canJoin = accessCode.trim().length > 0 && playerName.trim().length > 0;
  const displayError = errorMessage ?? error ?? null;

  const handleCreateSession = async () => {
    if (!canCreate || isCreating) {
      return;
    }
    try {
      setErrorMessage(null);
      resetError();
      setIsCreating(true);
      await createSession(adminName);
      setAdminName("");
      router.push("/session");
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "No pudimos crear la sesion.");
    } finally {
      setIsCreating(false);
    }
  };

  const handleJoinSession = async () => {
    if (!canJoin || isJoining) {
      return;
    }
    try {
      setErrorMessage(null);
      resetError();
      setIsJoining(true);
      await joinSession(accessCode, playerName);
      setPlayerName("");
      setAccessCode("");
      router.push("/session");
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "No pudimos unirte.");
    } finally {
      setIsJoining(false);
    }
  };

  const hasSessions = sessions.length > 0;
  const phaseLabels: Record<string, string> = {
    lobby: "En sala",
    collecting: "Preguntas",
    presenting: "Respuestas",
    summary: "Resumen",
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.container}>
        <Text style={styles.title}>Yuyotronic</Text>
        <Text style={styles.subtitle}>Preguntas anonimas. Risas garantizadas.</Text>

        <Section title="Crear sesion">
          <Text style={styles.helperText}>
            Eres la persona que controla el juego. Crea una sesion y comparte el codigo con el grupo.
          </Text>
          <Text style={styles.label}>Tu nombre</Text>
          <TextInput
            value={adminName}
            onChangeText={(value) => {
              resetError();
              setErrorMessage(null);
              setAdminName(value);
            }}
            placeholder="Ej. Fer"
            style={styles.input}
            placeholderTextColor="#64748b"
          />
          <Pressable
            style={[
              styles.primaryButton,
              (!canCreate || isCreating || status === "connecting") ? styles.buttonDisabled : null,
            ]}
            onPress={handleCreateSession}
            disabled={!canCreate || isCreating || status === "connecting"}
          >
            <Text style={styles.primaryButtonText}>Crear y entrar</Text>
          </Pressable>
        </Section>

        <Section title="Unirme con codigo">
          <Text style={styles.helperText}>Ingresa el codigo compartido y tu nombre para sumarte.</Text>
          <Text style={styles.label}>Codigo</Text>
          <TextInput
            value={accessCode}
            onChangeText={(value) => {
              resetError();
              setErrorMessage(null);
              setAccessCode(value.toUpperCase());
            }}
            autoCapitalize="characters"
            autoCorrect={false}
            placeholder="ABCDE"
            maxLength={6}
            style={styles.input}
            placeholderTextColor="#64748b"
          />
          <Text style={styles.label}>Tu nombre</Text>
          <TextInput
            value={playerName}
            onChangeText={(value) => {
              resetError();
              setErrorMessage(null);
              setPlayerName(value);
            }}
            placeholder="Ej. Valexd"
            style={styles.input}
            placeholderTextColor="#64748b"
          />
          <Pressable
            style={[
              styles.secondaryButton,
              (!canJoin || isJoining || status === "connecting") ? styles.buttonDisabled : null,
            ]}
            onPress={handleJoinSession}
            disabled={!canJoin || isJoining || status === "connecting"}
          >
            <Text style={styles.secondaryButtonText}>Unirme</Text>
          </Pressable>
        </Section>

        {hasSessions ? (
          <Section title="Sesiones activas">
            {sessions.map((session) => (
              <View key={session.id} style={styles.sessionRow}>
                <View>
                  <Text style={styles.sessionCode}>Codigo {session.code}</Text>
                  <Text style={styles.sessionHelper}>{session.players.length} jugadores</Text>
                </View>
                <Text style={styles.sessionPhase}>
                  {phaseLabels[session.phase] ?? session.phase}
                </Text>
              </View>
            ))}
            <Text style={styles.helperMuted}>
              Si ves varias sesiones es porque se juegan desde este mismo dispositivo.
            </Text>
          </Section>
        ) : null}

        {displayError ? <Text style={styles.errorText}>{displayError}</Text> : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: "#0f172a",
  },
  container: {
    padding: 24,
    gap: 20,
  },
  title: {
    color: "#38bdf8",
    fontSize: 28,
    fontWeight: "700",
  },
  subtitle: {
    color: "#cbd5f5",
    fontSize: 16,
  },
  card: {
    backgroundColor: "#1e293b",
    borderRadius: 16,
    padding: 20,
    gap: 14,
  },
  cardTitle: {
    color: "#f8fafc",
    fontSize: 18,
    fontWeight: "600",
  },
  cardContent: {
    gap: 12,
  },
  helperText: {
    color: "#cbd5f5",
  },
  helperMuted: {
    color: "#94a3b8",
    fontSize: 12,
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
    fontSize: 16,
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
  },
  secondaryButtonText: {
    color: "#f8fafc",
    fontSize: 16,
    fontWeight: "600",
  },
  buttonDisabled: {
    opacity: 0.5,
  },
  sessionRow: {
    backgroundColor: "#0f172a",
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 16,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  sessionCode: {
    color: "#f8fafc",
    fontSize: 16,
    fontWeight: "600",
  },
  sessionHelper: {
    color: "#94a3b8",
  },
  sessionPhase: {
    color: "#fbbf24",
    fontWeight: "600",
  },
  errorText: {
    color: "#f87171",
    textAlign: "center",
    fontWeight: "600",
  },
});
