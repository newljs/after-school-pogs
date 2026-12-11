package com.afterschoolpogs.app.ui

import android.app.Application
import android.widget.Toast
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.afterschoolpogs.app.audio.GameAudio
import com.afterschoolpogs.app.data.Card
import com.afterschoolpogs.app.data.CardCatalog
import com.afterschoolpogs.app.data.GameEngine
import com.afterschoolpogs.app.data.GameSave
import com.afterschoolpogs.app.data.SaveStore
import com.afterschoolpogs.app.data.StrikeResult
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlin.random.Random

data class UiState(
    val save: GameSave? = null,
    val cards: List<Card> = emptyList(),
    val loading: Boolean = true,
    val revision: Long = 0,
    val message: String? = null
)

class GameViewModel(application: Application) : AndroidViewModel(application) {

    private val catalog = CardCatalog(application)
    private val store = SaveStore(application)
    private val audio = GameAudio(application)
    private val app: Application = application

    private var cards: List<Card> = emptyList()
    private var byId: Map<String, Card> = emptyMap()
    private var save: GameSave = GameSave()

    private val _ui = MutableStateFlow(UiState())
    val ui: StateFlow<UiState> = _ui.asStateFlow()

    val cardMap: Map<String, Card> get() = byId

    init {
        viewModelScope.launch {
            val loaded = withContext(Dispatchers.IO) { catalog.load() }
            if (loaded.isEmpty()) {
                _ui.value = UiState(save = null, cards = emptyList(), loading = false)
                return@launch
            }
            cards = loaded
            byId = loaded.associateBy { it.id }
            val restored = withContext(Dispatchers.IO) { store.load(loaded) }
            save = restored ?: GameEngine.newGame(loaded)
            val restocked = GameEngine.refreshDailyBox(save, loaded)
            val repooled = GameEngine.refreshPool(save, loaded)
            if (restored == null || restocked || repooled) {
                withContext(Dispatchers.IO) { store.save(save) }
            }
            audio.setMuted(save.muted)
            publish()
        }
    }

    fun card(id: String?): Card? = id?.let { byId[it] }

    fun cardOf(ids: List<String>): List<Card> = ids.mapNotNull { byId[it] }

    // ---- 小卖部 ----

    fun buyPack(slot: Int): Boolean {
        val pack = save.box.getOrNull(slot)
        if (save.pending != null) return false
        if (pack == null || pack.bought) {
            toast("这包已经卖掉了")
            return false
        }
        if (save.coins < 1) {
            toast("零花钱不足，去拍卡场赢一点")
            return false
        }
        if (!GameEngine.buyPack(save, slot)) return false
        persist()
        return true
    }

    // ---- 拆包 ----

    fun tear() {
        if (GameEngine.tearPack(save)) persist()
    }

    fun reveal(slot: Int) {
        if (GameEngine.revealCard(save, slot)) persist()
    }

    fun revealAll() {
        var changed = false
        for (slot in 0 until GameEngine.PACK_SIZE) {
            if (GameEngine.revealCard(save, slot)) changed = true
        }
        if (changed) persist()
    }

    fun collect(): Boolean {
        if (!GameEngine.collectPack(save)) return false
        toast("五张圆卡已放进卡册")
        persist()
        return true
    }

    // ---- 拍卡场 ----

    fun startMatch(ids: List<String>): Boolean {
        if (!GameEngine.startMatch(save, ids, cards)) {
            toast("这三张卡凑不齐，换一组试试")
            return false
        }
        persist()
        return true
    }

    fun strike(x: Float, y: Float, timing: Float): StrikeResult? =
        performStrike(x, y, -x, -y, timing)

    fun cpuStrike(): StrikeResult? {
        val match = save.match ?: return null
        if (match.isFinished || match.isPlayerTurn) return null
        val edge = Random.nextFloat() < 0.78f
        val precision = Random.nextFloat()
        val timing = when {
            precision < 0.30f -> 0.625f
            precision < 0.78f -> 0.43f + Random.nextFloat() * 0.32f
            else -> 0.22f
        }
        val x = if (edge) -0.85f else -0.25f
        val y = Random.nextFloat() * 0.18f - 0.09f
        return performStrike(x, y, -x, -y, timing)
    }

    private fun performStrike(x: Float, y: Float, dx: Float, dy: Float, timing: Float): StrikeResult? {
        val match = save.match ?: return null
        if (match.isFinished) return null
        val isPlayer = match.isPlayerTurn
        val round = match.round
        val attackerId = (if (isPlayer) match.player else match.enemy).getOrNull(round) ?: return null
        val targetId = (if (isPlayer) match.enemy else match.player).getOrNull(round) ?: return null
        val attacker = byId[attackerId] ?: return null
        val target = byId[targetId] ?: return null
        val result = GameEngine.evaluateStrike(x, y, dx, dy, timing, attacker.tier, target.tier)
        if (!GameEngine.recordStrike(save, match.turn, result.flip)) return result
        persist(result.label)
        return result
    }

    fun finishMatch() {
        if (save.match == null) return
        save.match = null
        persist()
    }

    fun evaluatePractice(targetId: String, x: Float, y: Float, timing: Float): StrikeResult? {
        val target = byId[targetId] ?: return null
        val attacker = byId[GameEngine.STARTER_CARDS[0]] ?: target
        return GameEngine.evaluateStrike(x, y, -x, -y, timing, attacker.tier, target.tier)
    }

    fun awardPractice(): Boolean {
        if (!GameEngine.awardPracticeReward(save)) return false
        toast("首次拍翻，奖励 1 枚零花钱")
        persist("首次拍翻，奖励 1 枚零花钱")
        return true
    }

    fun practiceTarget(): Card? {
        if (cards.isEmpty()) return null
        return GameEngine.practiceTarget(cards)
    }

    // ---- 通用 ----

    fun toggleMute() {
        save.muted = !save.muted
        audio.setMuted(save.muted)
        persist()
    }

    fun resetSave() {
        store.clear()
        save = GameEngine.newGame(cards)
        GameEngine.refreshDailyBox(save, cards)
        persist("已重置存档")
    }

    fun playTrack(track: String) {
        audio.play(track)
    }

    /** 应用长时间挂在前台跨过零点时，前台每分钟检查一次补货。 */
    fun checkRestock() {
        if (cards.isEmpty()) return
        val restocked = GameEngine.refreshDailyBox(save, cards)
        val repooled = GameEngine.refreshPool(save, cards)
        if (restocked || repooled) persist(if (restocked) "新的一盒上架了" else null)
    }

    private fun persist(message: String? = _ui.value.message) {
        store.save(save)
        publish(message)
    }

    private fun publish(message: String? = _ui.value.message) {
        _ui.value = UiState(
            save = save,
            cards = cards,
            loading = false,
            revision = _ui.value.revision + 1,
            message = message
        )
    }

    private fun toast(text: String) {
        Toast.makeText(app, text, Toast.LENGTH_SHORT).show()
    }

    override fun onCleared() {
        audio.release()
        super.onCleared()
    }
}
