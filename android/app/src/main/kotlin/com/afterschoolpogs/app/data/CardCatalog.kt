package com.afterschoolpogs.app.data

import android.content.Context
import kotlinx.serialization.json.Json

/** 从 assets/cards.json 读卡池，字段与网页版 manifest 兼容。 */
class CardCatalog(private val context: Context) {

    private val json = Json { ignoreUnknownKeys = true }

    fun load(): List<Card> = runCatching {
        val raw = context.assets.open("cards.json").bufferedReader().use { it.readText() }
        json.decodeFromString(CardManifest.serializer(), raw).cards
    }.getOrDefault(emptyList())
}

/** 存档：放进 SharedPreferences，结构校验不过就重开一局。 */
class SaveStore(context: Context) {

    private val prefs = context.getSharedPreferences("after-school-pogs", Context.MODE_PRIVATE)
    private val json = Json {
        ignoreUnknownKeys = true
        encodeDefaults = true
    }

    fun load(cards: List<Card>): GameSave? {
        val raw = prefs.getString(KEY, null) ?: return null
        var save: GameSave? = null
        try {
            save = json.decodeFromString(GameSave.serializer(), raw)
        } catch (_: Throwable) {
            save = null
        }
        val decoded = save ?: return null
        if (!GameEngine.isValid(decoded, cards)) return null
        return decoded
    }

    fun save(save: GameSave) {
        prefs.edit()
            .putString(KEY, json.encodeToString(GameSave.serializer(), save))
            .apply()
    }

    fun clear() {
        prefs.edit().remove(KEY).apply()
    }

    private companion object {
        const val KEY = "save-v1"
    }
}
