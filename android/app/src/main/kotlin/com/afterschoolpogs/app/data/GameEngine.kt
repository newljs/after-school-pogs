package com.afterschoolpogs.app.data

import java.util.Calendar
import kotlin.math.abs
import kotlin.math.hypot
import kotlin.random.Random

/**
 * 游戏规则的 Kotlin 版，逐条对应 `game-state.mjs`。
 * 纯函数 + 原地修改 GameSave，不依赖 Android，可单独做单元测试。
 */
object GameEngine {

    const val BOX_SIZE = 40
    const val PACK_SIZE = 5
    val STARTER_CARDS = listOf("small-classic-01", "table-02", "table-07")

    private val TIER_WEIGHTS = listOf(
        Tier.CLASSIC to 60,
        Tier.RARE to 25,
        Tier.ULTIMATE to 10,
        Tier.BLACK_GOLD to 4,
        Tier.CHAMPION to 1
    )

    const val SWEEP_MS = 1500f
    const val GOOD_START = 0.44f
    const val PERFECT_START = 0.575f
    const val PERFECT_END = 0.675f
    const val GOOD_END = 0.80f

    fun shopDay(): Int {
        val now = Calendar.getInstance()
        return now.get(Calendar.YEAR) * 10000 +
            (now.get(Calendar.MONTH) + 1) * 100 +
            now.get(Calendar.DAY_OF_MONTH)
    }

    fun poolVersion(cards: List<Card>): String = cards.map { it.id }.sorted().joinToString("|")

    fun makeBox(
        cards: List<Card>,
        random: Random = Random.Default,
        firstBox: Boolean = false
    ): MutableList<BoxPack> {
        val common = cards.filter { it.tier == Tier.CLASSIC }
        val rare = cards.filter { it.tier == Tier.RARE }
        val eligible: (String) -> List<Card> = { tier -> cards.filter { it.tier == tier } }
        val cardFrom: (List<Card>) -> String = { pool -> (if (pool.isNotEmpty()) pool else cards).random(random).id }

        fun draw(): String {
            var roll = random.nextDouble() * 100.0
            var tier = Tier.CLASSIC
            for ((name, weight) in TIER_WEIGHTS) {
                roll -= weight
                if (roll < 0) {
                    tier = name
                    break
                }
            }
            return cardFrom(eligible(tier))
        }

        val box = MutableList(BOX_SIZE) {
            BoxPack(
                bought = false,
                cards = mutableListOf(cardFrom(common), draw(), cardFrom(common), cardFrom(rare), draw())
            )
        }
        if (firstBox && STARTER_CARDS.all { id -> common.any { it.id == id } }) {
            box[0] = BoxPack(
                bought = false,
                cards = mutableListOf(
                    STARTER_CARDS[0], cardFrom(rare), STARTER_CARDS[1],
                    cardFrom(eligible(Tier.BLACK_GOLD)), STARTER_CARDS[2]
                )
            )
        }
        return box
    }

    fun newGame(cards: List<Card>, random: Random = Random.Default): GameSave {
        val save = GameSave()
        save.boxDay = shopDay()
        save.poolVersion = poolVersion(cards)
        save.box = makeBox(cards, random, firstBox = true)
        save.owned = STARTER_CARDS
            .filter { id -> cards.any { it.id == id } }
            .associateWith { 1 }
            .toMutableMap()
        return save
    }

    /** 每天零点换一盒；返回是否发生了补货。 */
    fun refreshDailyBox(save: GameSave, cards: List<Card>, today: Int = shopDay()): Boolean {
        if (save.boxDay == 0) {
            save.boxDay = today
            return true
        }
        if (save.boxDay >= today) return false
        save.box = makeBox(cards)
        save.boxNumber += 1
        save.boxDay = today
        save.poolVersion = poolVersion(cards)
        return true
    }

    /** 卡池内容变化时，只替换没卖出去的包。 */
    fun refreshPool(save: GameSave, cards: List<Card>, random: Random = Random.Default): Boolean {
        val version = poolVersion(cards)
        if (save.poolVersion == version) return false
        val refresh = makeBox(cards, random, save.boxNumber == 1)
        save.box.forEachIndexed { index, pack ->
            if (!pack.bought) save.box[index] = refresh[index]
        }
        save.poolVersion = version
        return true
    }

    fun isValid(save: GameSave, cards: List<Card>): Boolean {
        val ids = cards.map { it.id }.toSet()
        fun validPack(list: List<String>) = list.size == PACK_SIZE && list.all { ids.contains(it) }
        if (save.version != 1 || save.coins < 0) return false
        if (save.box.size != BOX_SIZE) return false
        if (!save.box.all { validPack(it.cards) }) return false
        val pending = save.pending
        if (pending != null && !validPack(pending.cards)) return false
        val match = save.match
        if (match != null) {
            if (match.player.size != 3 || match.enemy.size != 3) return false
            if (match.turn < 0 || match.turn > 6) return false
        }
        return true
    }

    fun buyPack(save: GameSave, slot: Int): Boolean {
        val pack = save.box.getOrNull(slot) ?: return false
        if (save.pending != null || save.coins < 1 || pack.bought) return false
        save.coins -= 1
        pack.bought = true
        save.pending = PendingPack(
            slot = slot,
            cards = pack.cards.toMutableList(),
            opened = false,
            revealed = mutableListOf(),
            receipt = mutableMapOf()
        )
        return true
    }

    fun tearPack(save: GameSave): Boolean {
        val pending = save.pending ?: return false
        if (pending.opened) return false
        pending.opened = true
        return true
    }

    fun revealCard(save: GameSave, slot: Int): Boolean {
        val pending = save.pending ?: return false
        if (!pending.opened) return false
        val id = pending.cards.getOrNull(slot) ?: return false
        if (pending.revealed.contains(slot)) return false
        val inPack = pending.revealed.count { pending.cards[it] == id }
        pending.receipt[slot.toString()] = (save.owned[id] ?: 0) + inPack + 1
        pending.revealed.add(slot)
        return true
    }

    fun collectPack(save: GameSave): Boolean {
        val pending = save.pending ?: return false
        if (pending.revealed.size != PACK_SIZE) return false
        for (id in pending.cards) save.owned[id] = (save.owned[id] ?: 0) + 1
        save.packsOpened += 1
        save.pending = null
        return true
    }

    fun wagerCopies(save: GameSave, card: Card): Int = (save.owned[card.id] ?: 0).coerceAtLeast(0)

    fun ownedCards(save: GameSave, cards: List<Card>): List<Card> =
        cards.filter { (save.owned[it.id] ?: 0) > 0 }

    fun startMatch(
        save: GameSave,
        player: List<String>,
        cards: List<Card>,
        random: Random = Random.Default
    ): Boolean {
        val current = save.match
        if (current != null && current.turn < 6) return false
        if (player.size != 3) return false
        val remaining = cards.associate { it.id to (save.owned[it.id] ?: 0) }.toMutableMap()
        for (id in player) {
            val count = remaining[id] ?: 0
            if (count < 1) return false
            remaining[id] = count - 1
        }
        val small = cards.filter { it.displayScale <= 1f }
        val pool = if (small.isNotEmpty()) small else cards
        val enemy = List(3) { pool.random(random).id }
        save.match = MatchState(
            player = player.toMutableList(),
            enemy = enemy.toMutableList(),
            turn = 0,
            records = mutableListOf()
        )
        return true
    }

    /** 蓄力指针位置：0 到 1 往返，一个完整来回 3 秒。 */
    fun chargePosition(elapsedMs: Long): Float {
        val travel = ((elapsedMs.coerceAtLeast(0).toFloat() / SWEEP_MS) % 2f)
        return if (travel <= 1f) travel else 2f - travel
    }

    fun chargeBand(position: Float): ChargeBand = when {
        position < GOOD_START -> ChargeBand.WEAK
        position > GOOD_END -> ChargeBand.OVER
        position >= PERFECT_START && position <= PERFECT_END -> ChargeBand.PERFECT
        else -> ChargeBand.GOOD
    }

    fun evaluateStrike(
        x: Float,
        y: Float,
        dx: Float,
        dy: Float,
        timing: Float,
        attackerTier: String,
        targetTier: String
    ): StrikeResult {
        val radius = hypot(x, y)
        if (radius > 1.20f) return StrikeResult(false, false, "拍偏了，试试卡片边缘")
        if (radius < 0.52f) return StrikeResult(false, true, "拍在正中间了，往外挪一点")
        val band = chargeBand(timing)
        if (band == ChargeBand.WEAK) return StrikeResult(false, true, "蓄力偏轻，等指针再往金区走一点")
        if (band == ChargeBand.OVER) return StrikeResult(false, true, "蓄力过猛，卡片滑开了")

        val directionLength = hypot(dx, dy).takeIf { it > 0f } ?: 1f
        val inward = -(x * dx + y * dy) / (radius * directionLength)
        val penalty = if (band == ChargeBand.PERFECT) 0f else 0.17f + abs(timing - 0.625f) * 0.23f
        val score = 1f - abs(radius - 0.86f) * 0.92f - (1f - inward) * 0.28f - penalty
        val attackerRank = Tier.rank(attackerTier)
        val targetRank = Tier.rank(targetTier)
        val advantage = if (attackerRank > targetRank) {
            minOf(0.018f, (attackerRank - targetRank) * 0.006f)
        } else 0f
        val flip = radius <= 1.10f && score + advantage >= 0.74f
        val label = when {
            flip && band == ChargeBand.PERFECT -> "完美时机，拍翻了！"
            flip -> "漂亮，拍翻了！"
            band == ChargeBand.GOOD && inward > 0.65f -> "擦到了，试试在金色区锁定力度"
            else -> "擦到了，再试试朝卡心出手"
        }
        return StrikeResult(flip, true, label)
    }

    fun recordStrike(save: GameSave, expectedTurn: Int, flipped: Boolean): Boolean {
        val match = save.match ?: return false
        if (match.turn != expectedTurn || match.turn >= 6) return false
        val isPlayer = match.turn % 2 == 0
        val round = match.turn / 2
        val target = (if (isPlayer) match.enemy else match.player).getOrNull(round) ?: return false
        if (flipped) {
            if (isPlayer) {
                save.owned[target] = (save.owned[target] ?: 0) + 1
                save.won += 1
            } else {
                val count = save.owned[target] ?: 0
                if (count < 1) return false
                save.owned[target] = count - 1
                save.lost += 1
            }
        }
        match.records.add(StrikeRecord(isPlayer = isPlayer, flipped = flipped, target = target))
        match.turn += 1
        if (match.turn == 6) save.coins += 1
        return true
    }

    /** 练习场首次拍翻奖励 1 枚零花钱，每个存档只发一次。 */
    fun awardPracticeReward(save: GameSave): Boolean {
        if (save.practiceReward) return false
        save.practiceReward = true
        save.coins += 1
        return true
    }

    fun practiceTarget(cards: List<Card>, random: Random = Random.Default): Card {
        val pool = cards.filter { it.displayScale <= 1f }
        return (if (pool.isNotEmpty()) pool else cards).random(random)
    }
}

enum class ChargeBand { WEAK, GOOD, PERFECT, OVER }
