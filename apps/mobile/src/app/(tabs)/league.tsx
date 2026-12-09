import { teamInfo } from "@pickpool/engine";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { Share, Text, View } from "react-native";

import { api } from "@/lib/api";
import { rulesSummary } from "@/lib/rules";
import { useLeagues } from "@/lib/useLeague";
import { useApp } from "@/store/app";
import {
  Button,
  Card,
  Chip,
  Display,
  Icon,
  Label,
  Row,
  Screen,
  SectionTitle,
  Spacer,
  Tap,
  TeamBadge,
} from "@/ui/kit";
import { C, F, R, S, alpha, themed } from "@/ui/theme";

export default function LeagueTab() {
  const { list, current, setLeague } = useLeagues();
  const favorite = useApp((s) => s.favoriteTeam);

  if (!current) {
    return (
      <Screen>
        <Display size={40}>League</Display>
        <Button
          label="Create league"
          icon="plus"
          onPress={() => router.push("/new-league")}
        />
        <Button
          label="Join with code"
          kind="secondary"
          onPress={() => router.push("/join-league")}
        />
      </Screen>
    );
  }
  const commish =
    current.myRole === "commissioner" || current.myRole === "co_commissioner";
  const follower = current.myRole === "follower";

  return (
    <Screen>
      <View style={{ gap: 4 }}>
        <Label>
          {current.memberCount} players · {current.season} season
        </Label>
        <Display size={38}>{current.name}</Display>
      </View>

      {commish && (
        <Tap haptic onPress={() => router.push("/commissioner")}>
          <LinearGradient
            colors={[C.heroFrom, C.card]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[styles.commish, { borderColor: alpha(C.accent, 0.3) }]}
          >
            <View style={[styles.commishIcon, { backgroundColor: C.accent }]}>
              <Icon name="shield" color={C.accentInk} size={22} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Label color={C.accent}>Commissioner centre</Label>
              <Text style={styles.title}>Invites, dues and rules</Text>
              <Text style={styles.meta}>
                Import emails, send personal invites, tick off who has paid you.
              </Text>
            </View>
            <Icon name="chevronRight" color={C.sub} />
          </LinearGradient>
        </Tap>
      )}

      {follower && (
        <Card style={{ gap: S.md }}>
          <Label>Following</Label>
          <Text style={styles.meta}>
            You see this league&apos;s standings and picks once each game locks.
            You aren&apos;t playing in it.
          </Text>
          <Button
            small
            kind="secondary"
            label="Unfollow league"
            onPress={() =>
              api
                .followLeague(current.id, false)
                .then(() => router.replace("/"))
            }
          />
        </Card>
      )}

      {!follower && (
        <Card style={{ gap: S.md }}>
          <Label>Invite code</Label>
          <Row>
            <Text style={styles.code}>{current.inviteCode}</Text>
            <Spacer />
            <Button
              small
              icon="share"
              label="Share"
              onPress={() =>
                Share.share({
                  message: `Join ${current.name} on PickPool: https://pickpool.expo.app/join-league?code=${current.inviteCode} (code ${current.inviteCode})`,
                })
              }
            />
          </Row>
        </Card>
      )}

      <SectionTitle title="Rules" />
      <Card style={{ gap: S.md }}>
        {rulesSummary(current.rules).map((r) => (
          <Row key={r} gap={S.md} style={{ alignItems: "flex-start" }}>
            <View style={[styles.ruleDot, { backgroundColor: C.accent }]} />
            <Text style={styles.rule}>{r}</Text>
          </Row>
        ))}
      </Card>

      <SectionTitle title="Your team" />
      <Tap haptic onPress={() => router.push("/team")} style={styles.rowCard}>
        {favorite ? (
          <TeamBadge team={favorite} size={40} />
        ) : (
          <View style={styles.emptyBadge}>
            <Icon name="star" color={C.dim} />
          </View>
        )}
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>
            {favorite
              ? `${teamInfo(favorite).market} ${teamInfo(favorite).nickname}`
              : "Choose your team"}
          </Text>
          <Text style={styles.meta}>
            {favorite
              ? "Your app is wearing their colours"
              : "Theme the app in their colours"}
          </Text>
        </View>
        <Icon name="chevronRight" color={C.dim} />
      </Tap>

      {list.length > 1 && (
        <>
          <SectionTitle title="Switch league" />
          {list.map((l) => (
            <Tap
              key={l.id}
              haptic
              onPress={() => setLeague(l.id)}
              style={[
                styles.rowCard,
                l.id === current.id && { borderColor: alpha(C.accent, 0.4) },
              ]}
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.title}>{l.name}</Text>
                <Text style={styles.meta}>
                  {l.memberCount} players ·{" "}
                  {l.rules.mode === "ats"
                    ? "Against the spread"
                    : "Straight-up"}
                </Text>
              </View>
              {l.id === current.id ? (
                <Chip label="Showing" tone="accent" />
              ) : (
                <Icon name="chevronRight" color={C.dim} />
              )}
            </Tap>
          ))}
        </>
      )}

      <SectionTitle title="Settings" />
      <Tap
        haptic
        onPress={() => router.push("/settings")}
        style={styles.rowCard}
      >
        <View style={styles.emptyBadge}>
          <Icon name="gear" color={C.sub} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Appearance and account</Text>
          <Text style={styles.meta}>
            Light or dark mode, your team, sign out
          </Text>
        </View>
        <Icon name="chevronRight" color={C.dim} />
      </Tap>
    </Screen>
  );
}

const styles = themed(() => ({
  commish: {
    flexDirection: "row",
    alignItems: "center",
    gap: S.md,
    borderRadius: R.lg,
    borderWidth: 1,
    padding: S.lg,
  },
  commishIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  title: { fontFamily: F.bold, fontSize: 15, color: C.text },
  meta: { fontFamily: F.medium, fontSize: 12, color: C.dim },
  code: {
    fontFamily: F.displayHeavy,
    fontSize: 36,
    letterSpacing: 6,
    color: C.text,
  },
  ruleDot: { width: 6, height: 6, borderRadius: 3, marginTop: 7 },
  rule: {
    fontFamily: F.body,
    fontSize: 14,
    lineHeight: 20,
    color: C.text,
    flex: 1,
  },
  rowCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: S.md,
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.lineSoft,
    borderRadius: R.lg,
    padding: S.md,
  },
  emptyBadge: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: C.cardHi,
    alignItems: "center",
    justifyContent: "center",
  },
}));
