# 放学后圆卡摊 · Android（Compose 原生版）

平板优先的原生重写。卡池、存档字段与拍卡规则与网页版共用同一套数据，不依赖 WebView。

## 构建

需要 JDK 17+、Android SDK（compileSdk 35，`local.properties` 指向本机 SDK）。

```sh
cd android
./gradlew assembleDebug
# 产物：app/build/outputs/apk/debug/app-debug.apk
```

首次构建会下载 Gradle 8.11.1、AGP 8.7.3 与 Compose 依赖。仓库默认走国内镜像：Gradle 发行版用腾讯云镜像，Maven 依赖优先阿里云（`settings.gradle.kts` 里仍保留 `google()` / `mavenCentral()` 兜底）。在海外网络下可以把 `gradle/wrapper/gradle-wrapper.properties` 的 `distributionUrl` 和 `settings.gradle.kts` 的镜像段换回官方源。

装到平板：

```sh
adb install -r app/build/outputs/apk/debug/app-debug.apk
```

## 目录

| 路径 | 作用 |
| --- | --- |
| `app/src/main/kotlin/com/afterschoolpogs/app/MainActivity.kt` | 单 Activity，edge-to-edge，挂 `PogsApp` |
| `data/GameEngine.kt` | 规则层，逐条对应 `game-state.mjs`，无 Android 依赖 |
| `data/GameSave.kt` · `data/CardCatalog.kt` | 存档模型、卡池与存档读写 |
| `audio/GameAudio.kt` | MediaPlayer 背景音乐，随场景切轨 |
| `ui/GameViewModel.kt` | 状态持有者，所有操作落盘后推送 `UiState` |
| `ui/PogsApp.kt` | 自适应根布局、顶栏、导航栏/底部栏、重置存档 |
| `ui/screens/` | 小卖部、拆卡包、卡册、拍卡场 |
| `ui/components/` | 圆卡绘制（翻面/箔光/剪影）、资源解码、纸张面板等 |
| `app/src/main/assets/` | 115 张卡面、卡背、包装、场景图、两轨音乐、`cards.json` |

## 平板适配

- **断点**：`screenWidthDp >= 840` 进入平板形态，底部导航换成 104dp 的导航栏，正文宽度上限 1280dp；`600–839dp` 仍用底部导航但网格列数自动变多。
- **小卖部**：平板是「卡盒网格 + 304dp 侧栏（卡册进度、拍卡入口）」，手机是网格 + 底部购买条。
- **卡册**：平板三栏（筛选栏 232dp / 卡片网格 / 详情面板 320dp），手机把筛选压成横向滚动条，详情改为弹窗。
- **拍卡场**：平板是拍卡桌 + 300dp 战况栏（三张出战卡去向、本局记录），手机把战况收到桌下；选卡页的圆卡网格随宽度增列。
- **开包页**：五张卡的直径按可用宽度和每行张数计算，平板一行五张，手机 3 + 2，不会在窄屏溢出。
- 不锁定方向，`android:resizeableActivity="true"`；分屏、折叠屏、横竖屏切换都按当前宽度重新走断点。

## 与网页版的差异

- 渲染换成 Compose + Canvas：翻面用 `rotationY`，箔光用 sweep 渐变叠加，未收集卡渲染成剪影。
- 存档落在 SharedPreferences（key `save-v1`），字段与网页版 `after-school-pogs-v1` 一致，校验不过自动重开一局。
- 抽包权重、每包结构、每日补货、拍卡评分公式、稀有度隐藏加成全部照搬，未做数值改动。
- 网页版的「全部翻开」「帮我撕开」「示范一拍」保留；手柄与全屏按钮未迁移。

## 已验证

- **构建**：`./gradlew assembleDebug` 成功（3 分 09 秒，35 个 task），产物 `app/build/outputs/apk/debug/app-debug.apk` 43.7 MB，`aapt2 dump badging` 读到包名 `com.afterschoolpogs.app`、versionName 0.6、minSdk 24、targetSdk 35、应用名「放学后圆卡摊」。
- **规则层**：`Card.kt` / `GameSave.kt` / `GameEngine.kt` 单独编译通过，并跑过冒烟测试：新手包内容、买包扣币、拆包翻牌入库、首次/重复计数、完美时机拍翻、拍偏/砸中心/蓄力偏轻、六次出手结算与 +1 零花钱、次日补货盒号递增。
- **资源层**：APK 内 125 个 assets 全部就位（115 张卡面 + 卡背 + 3 张包装 + 3 张场景 + 2 轨音乐 + `cards.json`）。
- **未覆盖**：本机没有可用虚拟化，模拟器起不来、也没有连真机，所以还没做运行期与平板布局的实机验证。

> 备注：assets 里的卡面统一改成 `cards/<id>.png|.webp`，包装图改为 `pack/pack-front.png` 等 ASCII 名。原因是 aapt2 在 Windows 下打不开中文文件名（会报 `failed to open file` 并静默跳过），网页版使用的 `实物圆卡重绘/` 目录不受影响。
