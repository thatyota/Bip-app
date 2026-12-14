// ===== COSMO + BLE (companheiro de telemovel) =====
// ESP32-C3 SuperMini + OLED 0.96" (SSD1306) + sensor touch TTP223
//
// NOVO - ligacao ao telemovel (BLE, servico UART NUS):
//   NAME:xxx ... dar / mudar o nome do Cosmo (guardado na flash)
//   FACE:n ..... 0 = cara aleatoria (comportamento normal)
//                1 = Normal, 2 = Kawaii, 3 = Amor, 4 = Zangado, 5 = Triste (cara fixa)
//                6 = Dormir (Z a subir), 7 = Pensar (nuvem), 8 = Curioso (chapeu + monoculo)
//                9 = Tetris (joga sozinho ate ganhar/perder), 10 = Bocejo, 11 = Tonto (espirais),
//                12 = Chorar, 13 = Surpresa, 14 = Musica (auscultadores/fones + danca), 15 = Ideia (lampada)
//   FEED ....... alimentar o Cosmo (mastiga, fica feliz, fome = 100%)
//   START ...... comeca jogo de PONG no telemovel (o Cosmo controla a raquete direita)
//   BALL:y ..... altura da bola, 0-64 (o Cosmo usa isto para jogar)
//   END:1 ...... o Cosmo GANHOU  -> danca da vitoria + confetis no OLED
//   END:0 ...... o Cosmo PERDEU  -> fica triste
//   PING ....... responde "PONG:ok"
//   GET ........ pede o estado atual
//
// O Cosmo ENVIA (notificacoes):
//   NAME:nome, FACE:n, HUNGER:n ... ao ligar / quando pedido com GET (3 mensagens curtas)
//   HUNGER:0-100 .......... nivel de fome (a fome desce ao longo de ~8h)
//   MOOD:n ................ 0 normal, 1 feliz, 2 triste, 3 zangado, 4 apaixonado, 5 com fome
//   CPADDLE:y ............. posicao da raquete do Cosmo (durante o jogo)

#include <U8g2lib.h>
#include <Wire.h>
#include <math.h>
#include <BLEDevice.h>
#include <BLEServer.h>
#include <BLEUtils.h>
#include <BLE2902.h>
#include <Preferences.h>

// ---------- PINS ----------
#define SCL_PIN 9
#define SDA_PIN 8
#define TOUCH_PIN 1

// ---------- DISPLAY ----------
U8G2_SSD1306_128X64_NONAME_F_HW_I2C u8g2(U8G2_R0, U8X8_PIN_NONE, SCL_PIN, SDA_PIN);

// ---------- BLE (Nordic UART Service) ----------
#define SERVICE_UUID "6E400001-B5A3-F393-E0A9-E50E24DCCA9E"
#define CHAR_RX_UUID "6E400002-B5A3-F393-E0A9-E50E24DCCA9E"   // telemovel -> Cosmo (write)
#define CHAR_TX_UUID "6E400003-B5A3-F393-E0A9-E50E24DCCA9E"   // Cosmo -> telemovel (notify)

BLECharacteristic* pTxChar = nullptr;
bool bleConnected = false;

// ---------- PERSISTENCIA (flash) ----------
Preferences prefs;
String cosmoName = "Cosmo";
uint8_t faceSel = 0;          // 0 = aleatoria, 1..5 = cara fixa
unsigned long lastFed = 0;    // millis() da ultima refeicao

// ---------- NORMAL EYES LOOK ----------
const int eyeW = 28;
const int eyeH = 30;
const int eyeR = 8;
const int gap  = 16;
const int cy   = 40;

// ---------- WATER REMINDER ----------
const unsigned long DRINKWATERREMINDER = 3600000UL;
bool thirsty = false;
unsigned long lastDrink = 0;

const unsigned char waterIcon[] PROGMEM = {
  0x00, 0x00, 0x00, 0x24, 0x00, 0x7E, 0x00, 0xBC,
  0x01, 0xDC, 0x02, 0x7E, 0x04, 0x3C, 0x08, 0x38,
  0x10, 0x30, 0x20, 0x60, 0x40, 0xC0, 0x41, 0x80,
  0x23, 0x00, 0x1E, 0x00, 0x0C, 0x00, 0x00, 0x00,
};

// ---------- WHERE THE EYES LOOK ----------
const float cornerX[4] = {-24, 24, -24, 24};
const float cornerY[4] = { -9, -9,   8,  8};
const int CENTER_CHANCE = 40;

// ---------- TIMING ----------
const unsigned LOOK_MIN = 3000, LOOK_MAX = 5500;
const unsigned BLINK_MIN = 3000, BLINK_MAX = 6000;
const unsigned KAWAII_MIN = 12000, KAWAII_MAX = 20000;
const unsigned HOLD_MIN = 2500, HOLD_MAX = 4000;
const unsigned GAME_MIN = 40000, GAME_MAX = 90000;
const float IN_MS  = 450;
const float OUT_MS = 350;

// ---------- SPEED ----------
const float SPEED   = 14.0f;
const float closeMs = 55;
const float openMs  = 85;

// ---------- TOUCH ----------
const unsigned BOOT_IGNORE_MS   = 1500;
const unsigned RELEASE_GRACE_MS = 60;
const unsigned TAP_MAX_MS       = 350;
const unsigned TAP_WINDOW_MS    = 1000;
const int      HIT_TAPS         = 3;
const unsigned PET_START_MS     = 500;

// ---------- HIT ----------
const unsigned HIT_OUCH_MS = 800;
const unsigned HIT_MOOD_MS = 2800;

// ---------- HEART REACTION ----------
const float PET_IN_MS  = 1100;
const float PET_OUT_MS = 700;
const float OUT_GROW   = 1.4f;
const float OUT_GROW_PART = 0.3f;
const unsigned HEART_SPAWN_MS = 130;

const float HEART_Y_BOTTOM = 80;
const float HEART_Y_TOP    = 16;
const float HEART_Y_MID    = 38;
const float RISE_PART      = 0.6f;

const float SWAY_X_MAIN = 7.0f;
const float SWAY_X_SLOW = 3.0f;
const float SWAY_TILT   = 2.0f;
const float SWAY_BOB    = 1.5f;

const unsigned TRAIL_LIFE_MS  = 260;
const unsigned TRAIL_EVERY_MS = 35;

// ---------- PONG (ecra do OLED) ----------
const int   PAD_H = 14;
const float PADDLE_SPEED = 75.0f;
const float SERVE_SPEED  = 80.0f;
const unsigned G_DUR[8] = {700, 800, 500, 0, 1200, 400, 500, 600};

// ---------- ESTADOS ----------
const int NORMAL   = 0;
const int K_IN     = 1;
const int K_HOLD   = 2;
const int K_OUT    = 3;
const int PET_IN   = 4;
const int PET_HOLD = 5;
const int PET_OUT  = 6;
const int HIT      = 7;
const int G_DESC   = 8;
const int G_LINE   = 9;
const int G_MORPH  = 10;
const int G_PLAY   = 11;
const int G_GOAL   = 12;
const int G_UNMORPH = 13;
const int G_UNLINE  = 14;
const int G_ASC     = 15;
// ----- novos estados (telemovel) -----
const int FEED     = 16;   // a comer
const int VICTORY  = 17;   // danca da vitoria + confetis
const int DEFEAT   = 18;   // triste por ter perdido
// ----- expressoes aleatorias novas (so quando a cara esta em "aleatoria") -----
const int X_SLEEP   = 19;  // a dormir        (FACE:6)
const int X_THINK   = 20;  // a pensar        (FACE:7)
const int X_CURIOUS = 21;  // curioso         (FACE:8)
const int X_TETRIS  = 22;  // joga tetris     (FACE:9)
const int X_YAWN    = 23;  // bocejo          (FACE:10)
const int X_DIZZY   = 24;  // tonto           (FACE:11)
const int X_CRY     = 25;  // chorar          (FACE:12)
const int X_SURPRISE= 26;  // surpresa        (FACE:13)
const int X_MUSIC   = 27;  // musica          (FACE:14)
const int X_IDEA    = 28;  // ideia           (FACE:15)
const int X_CONFUSED= 29;  // confuso         (FACE:16)
int state = NORMAL;

bool isGameState(int s) { return s >= G_DESC && s <= G_ASC; }
bool isExprState(int s) { return s >= X_SLEEP && s <= X_CONFUSED; }

const unsigned long FEED_DUR    = 2600;   // duracao de "a comer"
const unsigned long VICTORY_DUR = 3400;   // danca da vitoria
const unsigned long DEFEAT_DUR  = 3200;   // tristeza
const unsigned long EXPR_DUR[11] = {6500, 6000, 7000, 40000, 4500, 5000, 5500, 3500, 12000, 4500, 7000};  // na ordem X_SLEEP..X_IDEA

// ---------- VARIABLES ----------
float posX = 0, posY = 0;
float targetX = 0, targetY = 0;
float kp = 0;
float petP = 0;
float swayAmt = 0;
int lastCorner = -1;
bool blinkedAtTarget = true;
bool blinking = false;
unsigned long blinkStart = 0, nextBlink = 0, nextLook = 0, nextKawaii = 0, nextGame = 0;
unsigned long holdUntil = 0, lastFrame = 0;
unsigned long specialStart = 0;   // inicio de FEED / VICTORY / DEFEAT / expressoes
uint8_t musicVar = 0;             // 0 = auscultadores, 1 = fones com fio
unsigned long faceEnterAt = 0;    // quando a cara fixa foi escolhida (animacao de entrada)

// ---------- TOUCH ----------
bool armed = false;
bool contactActive = false;
bool contactConsumed = false;
unsigned long contactStart = 0, lastRawHigh = 0, lastTapTime = 0;
int tapCount = 0;
unsigned long bootIgnoreUntil = 0;

// ---------- HIT ----------
unsigned long hitStart = 0;
int hitMood = 0;

// ---------- PONG (OLED) ----------
unsigned long gT0 = 0;
float gd = 0, gl = 0, gm = 0;
float paddleL = 25, paddleR = 25;
float bx = 64, by = 32, bvx = 0, bvy = 0;
int hits = 0, rallyTarget = 4;
bool missL = false, missR = false;
float aimL = 0, aimR = 0;

// ---------- CORACOES ----------
#define MAX_HEARTS 16
struct RisingHeart { bool active; float x, y; float phase; float speed; float size; float period; float amp; };
RisingHeart hearts[MAX_HEARTS];
unsigned long nextHeartSpawn = 0;
float lastHeartX = 60;

#define MAX_GHOSTS 12
struct Ghost { bool active; float y; unsigned long born; };
Ghost ghosts[MAX_GHOSTS];
unsigned long lastGhost = 0;

// ---------- CONFETIS (vitoria) ----------
#define MAX_CONFETI 26
struct Confeto { float x, y, vx, vy; int w, h; };
Confeto confeti[MAX_CONFETI];

void initConfeti() {
  for (int i = 0; i < MAX_CONFETI; i++) {
    confeti[i].x = random(0, 128);
    confeti[i].y = random(-64, 0);
    confeti[i].vx = random(-9, 10);
    confeti[i].vy = random(22, 48);
    confeti[i].w = random(2, 4);
    confeti[i].h = random(2, 5);
  }
}

// ---------- PONG DO TELEMOVEL (o Cosmo joga contra ti) ----------
bool bleGameActive = false;
float bleBallY = 32;
float blePaddleY = 25;             // raquete do Cosmo (0..64)
float bleError = 0;                // erro propositado para deixar ganhar as vezes
unsigned long bleErrorUntil = 0, nextErrorPick = 0, lastPaddleSent = 0;

// ---------- FOME ----------
// 100% -> 0% em ~8 horas
int computeHunger() {
  long elapsed = (long)(millis() - lastFed);
  int h = 100 - (int)(elapsed / 288000L);
  return constrain(h, 0, 100);
}
int lastSentHunger = -1;
int lastSavedHunger = 100;   // ultimo nivel de fome guardado na flash
int lastMood = 0;
unsigned long nextHungerSent = 0;

// ---------- EASING ----------
float smooth(float t) {
  t = constrain(t, 0.0f, 1.0f);
  return t * t * (3.0f - 2.0f * t);
}
float easeOutBack(float t) {
  t = constrain(t, 0.0f, 1.0f);
  const float c1 = 1.70158f, c3 = c1 + 1.0f;
  float u = t - 1.0f;
  return 1.0f + c3 * u * u * u + c1 * u * u;
}
float easeOutCubic(float t) {
  t = constrain(t, 0.0f, 1.0f);
  float u = 1.0f - t;
  return 1.0f - u * u * u;
}
int lerpI(float a, float b, float t) { return (int)roundf(a + (b - a) * t); }

// ---------- BLINK ----------
float currentHeight(unsigned long now) {
  if (!blinking) return eyeH;
  float t = (float)(now - blinkStart);
  if (t < closeMs)          return eyeH - (eyeH - 3) * smooth(t / closeMs);
  if (t < closeMs + openMs) return 3 + (eyeH - 3) * smooth((t - closeMs) / openMs);
  blinking = false;
  return eyeH;
}
void startBlink(unsigned long now) { blinking = true; blinkStart = now; }


// ---------- PROTOTIPOS (usadas antes da definicao) ----------
void drawKawaii(float s, int bob);
void drawHeartEyes(unsigned long now);
void drawMoodEyes(unsigned long now, unsigned long el);
void drawLockedFace(unsigned long now);
void clearHeartsAndGhosts();
void spawnHeart(int yBase);
void drawRisingHearts(unsigned long now);
void drawExtraFace(int face, unsigned long now, unsigned long el);

// ---------- DRAW: CORACAO ----------
void drawHeart(int cx, int cy, float s) {
  if (s < 0.05f) return;
  int r   = (int)roundf(3.5f * s);
  int cxo = (int)roundf(3.0f * s);
  int cyo = (int)roundf(2.5f * s);
  int tip = (int)roundf(5.0f * s);
  u8g2.drawDisc(cx - cxo, cy - cyo, r);
  u8g2.drawDisc(cx + cxo, cy - cyo, r);
  u8g2.drawTriangle(cx - 2 * cxo - 1, cy - cyo + r / 2,
                    cx + 2 * cxo + 1, cy - cyo + r / 2,
                    cx,               cy + tip);
}

// ---------- DRAW: NORMAL EYES ----------
void drawNormalEyes(float hf, int bob) {
  float squash = 1.0f - smooth(max(kp, petP) / 0.35f);
  int h = (int)roundf(hf * squash);
  if (h < 2) return;
  int ox = (int)roundf(posX);
  int oy = (int)roundf(posY) + bob;
  int lx = 64 - gap / 2 - eyeW + ox;
  int rx = 64 + gap / 2 + ox;
  int y  = cy - h / 2 + oy;
  int r  = min(eyeR, h / 2);
  u8g2.drawRBox(lx, y, eyeW, h, r);
  u8g2.drawRBox(rx, y, eyeW, h, r);
}

// ---------- CARAS FIXAS (FACE:1..5) ----------
void drawAngryBrows() {
  int h = eyeH, ox = (int)roundf(posX), oy = (int)roundf(posY);
  int lx = 64 - gap / 2 - eyeW + ox;
  int rx = 64 + gap / 2 + ox;
  int y  = cy - h / 2 + oy;
  u8g2.setDrawColor(0);
  u8g2.drawTriangle(lx - 1, y - 1, lx + eyeW, y - 1, lx + eyeW, y + 13);
  u8g2.drawTriangle(rx + eyeW, y - 1, rx - 1, y - 1, rx - 1, y + 13);
  u8g2.setDrawColor(1);
}

void drawSadExtras(unsigned long now) {
  int h = eyeH, ox = (int)roundf(posX), oy = (int)roundf(posY) + 4;
  int lx = 64 - gap / 2 - eyeW + ox;
  int rx = 64 + gap / 2 + ox;
  int y  = cy - h / 2 + oy;
  u8g2.setDrawColor(0);
  u8g2.drawTriangle(lx - 1, y - 1, lx + eyeW, y - 1, lx - 1, y + 13);
  u8g2.drawTriangle(rx - 1, y - 1, rx + eyeW, y - 1, rx + eyeW, y + 13);
  u8g2.setDrawColor(1);
  int t1 = (int)((now / 50) % 14);
  int t2 = (int)((now / 50 + 7) % 14);
  int y1 = y + h - 8 + t1;
  int y2 = y + h - 8 + t2;
  if (y1 < 63) u8g2.drawDisc(lx + 5, y1, 2);
  if (y2 < 63) u8g2.drawDisc(rx + eyeW - 5, y2, 2);
  // boca triste
  u8g2.setDrawColor(0);
  u8g2.drawDisc(64 + ox, 60, 7, U8G2_DRAW_UPPER_LEFT | U8G2_DRAW_UPPER_RIGHT);
  u8g2.setDrawColor(1);
}

void drawLockedFace(unsigned long now) {
  switch (faceSel) {
    case 2:  // kawaii fixo
      drawNormalEyes(eyeH, 0);
      drawKawaii(1.0f, 0);
      break;
    case 3: { // olhos de coracao fixos
      float save = petP;
      petP = 1.0f;
      drawHeartEyes(now);
      petP = save;
      break;
    }
    case 4:  // zangado
      drawNormalEyes(eyeH, 0);
      drawAngryBrows();
      break;
    case 5:  // triste
      drawNormalEyes(eyeH, 0);
      drawSadExtras(now);
      break;
    case 6:  // dormir
    case 7:  // pensar
    case 8:  // curioso
    case 9:  // tetris
    case 10: // bocejo
    case 11: // tonto
    case 12: // chorar
    case 13: // surpresa
    case 14: // musica
    case 15: // ideia
    case 16: // confuso
      drawExtraFace(faceSel, now, now - faceEnterAt);
      break;
    default: // 1 = normal
      drawNormalEyes(currentHeight(now), 0);
      break;
  }
}

// ---------- DRAW: KAWAII ----------
void thickLine(int x0, int y0, int x1, int y1) {
  u8g2.drawLine(x0, y0 - 1, x1, y1 - 1);
  u8g2.drawLine(x0, y0,     x1, y1);
  u8g2.drawLine(x0, y0 + 1, x1, y1 + 1);
}

void drawKawaii(float s, int bob) {
  if (s < 0.1f) return;
  int ey = 34 + bob;
  int w = (int)roundf(8 * s);
  int h = (int)roundf(8 * s);
  int lx = 36;
  thickLine(lx - w, ey - h, lx + w, ey);
  thickLine(lx + w, ey,     lx - w, ey + h);
  int rx = 92;
  thickLine(rx + w, ey - h, rx - w, ey);
  thickLine(rx - w, ey,     rx + w, ey + h);
  int cr = (int)roundf(5 * s);
  int cyh = 50 + bob;
  u8g2.drawDisc(24, cyh, cr);
  u8g2.drawDisc(104, cyh, cr);
  if (cr >= 4) {
    u8g2.setDrawColor(0);
    u8g2.drawLine(22, cyh - 1, 21, cyh + 1);
    u8g2.drawLine(25, cyh - 1, 24, cyh + 1);
    u8g2.drawLine(102, cyh - 1, 101, cyh + 1);
    u8g2.drawLine(105, cyh - 1, 104, cyh + 1);
    u8g2.setDrawColor(1);
  }
  int mr = (int)roundf(9 * s);
  int my = 45 + bob;
  u8g2.drawDisc(64, my, mr, U8G2_DRAW_LOWER_LEFT | U8G2_DRAW_LOWER_RIGHT);
  if (mr >= 6) {
    u8g2.setDrawColor(0);
    u8g2.drawDisc(64, my + mr, mr / 2, U8G2_DRAW_UPPER_LEFT | U8G2_DRAW_UPPER_RIGHT);
    u8g2.setDrawColor(1);
  }
}

// =====================================================================
//     CARAS EXTRA: FACE:6..15 (dormir, pensar, curioso, tetris, bocejo, tonto, chorar, surpresa, musica, ideia)
//     el = milissegundos desde que a cara comecou (para as animacoes)
// =====================================================================
void line2(int x0, int y0, int x1, int y1) {      // linha com 2 px de espessura
  u8g2.drawLine(x0, y0, x1, y1);
  u8g2.drawLine(x0, y0 + 1, x1, y1 + 1);
}

void drawZ(int x, int y, int s, bool thick) {
  int h = s / 2;
  u8g2.drawLine(x - h, y - h, x + h, y - h);        // topo
  u8g2.drawLine(x + h, y - h, x - h, y + h);        // diagonal
  u8g2.drawLine(x - h, y + h, x + h, y + h);        // base
  if (thick) {
    u8g2.drawLine(x - h, y - h + 1, x + h, y - h + 1);
    u8g2.drawLine(x + h - 1, y - h, x - h - 1, y + h);
    u8g2.drawLine(x - h, y + h - 1, x + h, y + h - 1);
  }
}

// ---- helper: par de olhos (centro ox/cyy, tamanho w x h, espaco gp) ----
void eyePair(int ox, int cyy, int w, int h, int gp) {
  if (h < 2) h = 2;
  int r = min(eyeR, h / 2);
  int lx = 64 + ox - gp / 2 - w;
  int rx = 64 + ox + gp / 2;
  int y = cyy - h / 2;
  u8g2.drawRBox(lx, y, w, h, r);
  u8g2.drawRBox(rx, y, w, h, r);
}

// ---- DORMIR: olhos fechados em "_" (barras grossas), respira, Z a flutuar ----
void drawSleepFace(unsigned long now, unsigned long el) {
  float breath = sinf(now / 700.0f);
  int by = (int)roundf(breath);                      // sobe e desce 1 px
  eyePair(0, 43 + by, eyeW, 4, gap);                 // "_" "_"
  const int zsize[3] = {10, 6, 8};                   // grande, pequeno, medio
  for (int i = 0; i < 3; i++) {
    float p = (float)((now + (unsigned long)i * 1000UL) % 3000UL) / 3000.0f;
    float x = 92.0f + p * 22.0f + sinf(p * 7.0f + i) * 2.0f;
    float y = 36.0f - p * 30.0f;
    int s = (int)roundf(4.0f + (zsize[i] - 4) * p);  // cresce enquanto sobe
    if (p > 0.9f || y - s / 2 < 0 || x + s / 2 > 126) continue;   // nunca sai do ecra
    drawZ((int)roundf(x), (int)roundf(y), s, s >= 7);
  }
}

// ---- PENSAR: olhos normais a olhar para a nuvem, sobrancelha levantada ----
void drawThinkFace(unsigned long now, unsigned long el) {
  int dy = (int)roundf(sinf(now / 400.0f)) - 2;      // a nuvem flutua
  const int ccx[6] = {86, 94, 106, 116, 110, 98};
  const int ccy[6] = {16, 10, 8, 14, 21, 20};
  const int ccr[6] = {6, 8, 8, 8, 6, 6};
  for (int i = 0; i < 6; i++) u8g2.drawDisc(ccx[i], ccy[i] + dy, ccr[i]);
  u8g2.setDrawColor(0);
  for (int i = 0; i < 6; i++) u8g2.drawDisc(ccx[i], ccy[i] + dy, ccr[i] - 2);
  u8g2.setDrawColor(1);
  u8g2.drawDisc(80, 26 + dy, 3);                     // bolinhas ate a cara
  u8g2.drawDisc(76, 30 + dy, 2);
  unsigned seg = (unsigned)((el / 1500UL) % 3UL);
  unsigned long t = el % 1500UL;
  if (seg == 0) {
    int n = 1 + (int)(t / 380UL);
    if (n > 3) n = 3;
    for (int i = 0; i < n; i++) u8g2.drawDisc(93 + i * 8, 15 + dy, 1);
  } else if (seg == 1) {
    u8g2.setFont(u8g2_font_helvB10_tr);
    u8g2.drawStr(97, 21 + dy, "?");
  } else {
    drawHeart(101, 15 + dy, 1.1f);
  }
  int h = 26;
  unsigned long ph = el % 3400UL;
  if (ph < 140UL) h = 26 - (int)roundf(23.0f * sinf((float)ph / 140.0f * 3.14159f));
  int lx = 64 - gap / 2 - eyeW - 4;
  int rx = 64 + gap / 2 - 4;
  int y = 44 - h / 2;
  int r = min(eyeR, h / 2);
  int hl = max(2, h - 8);                            // olho esquerdo mais pequeno = "hmm..."
  u8g2.drawRBox(lx, 44 - hl / 2, eyeW, hl, min(eyeR, hl / 2));
  u8g2.drawRBox(rx, y, eyeW, h, r);
}

// ---- CURIOSO: chapeu de detetive + monoculo com corrente, olha em volta ----
void drawCuriousFace(unsigned long now, unsigned long el) {
  const float kx[7] = {0, -8, -8, 8, 8, 0, 0};
  const float ky[7] = {0, 0, 2, 0, 3, 3, 0};
  float fx = 0, fy = 0;
  if (el > 700UL) {
    unsigned long tt = el - 700UL;
    int idx = (int)((tt / 700UL) % 6UL);
    float frac = (float)(tt % 700UL) / 700.0f;
    float e = smooth(frac * 2.2f);
    fx = kx[idx] + (kx[idx + 1] - kx[idx]) * e;
    fy = ky[idx] + (ky[idx + 1] - ky[idx]) * e;
  }
  int ox = (int)roundf(fx), oy = (int)roundf(fy);

  // monoculo (cresce depois do chapeu), desenhado antes dos olhos
  float mp = (el > 500UL) ? (float)(el - 500UL) / 300.0f : 0.0f;
  int mr = (int)roundf(20.0f * easeOutBack(mp));
  int mcx = 86 + ox, mcy = 42 + oy;
  if (mr > 3) {
    u8g2.drawDisc(mcx, mcy, mr);
    u8g2.setDrawColor(0);
    u8g2.drawDisc(mcx, mcy, mr - 2);
    u8g2.setDrawColor(1);
  }
  int h = 26;
  unsigned long ph = el % 3000UL;
  if (el > 900UL && ph < 130UL) h = 26 - (int)roundf(23.0f * sinf((float)ph / 130.0f * 3.14159f));
  int lx = 64 - gap / 2 - eyeW + ox;
  int rx = 64 + gap / 2 + ox;
  int y = 42 - h / 2 + oy;
  int r = min(eyeR, h / 2);
  u8g2.drawRBox(lx, y, eyeW, h, r);
  u8g2.drawRBox(rx, y, eyeW, h, r);

  // chapeu cai de cima e assenta com um saltinho
  float hp = (float)el / 700.0f;
  int hy = -(int)roundf((1.0f - easeOutBack(hp)) * 28.0f) - 3;
  u8g2.drawRBox(20, 14 + hy, 88, 6, 3);              // aba
  u8g2.drawRBox(38, 0 + hy, 52, 17, 5);              // copa
  u8g2.setDrawColor(0);
  u8g2.drawBox(38, 10 + hy, 52, 3);                  // fita
  u8g2.drawTriangle(57, 0 + hy, 71, 0 + hy, 64, 7 + hy);
  u8g2.setDrawColor(1);

  if (mr >= 15) {                                    // corrente a balancar
    for (int k = 0; k < 9; k++) {
      int px = (int)roundf(mcx + 14 + k * 0.9f + sinf(now / 260.0f + k * 0.8f) * 1.2f);
      int py = (int)roundf(mcy + 14 + k * 1.1f);
      u8g2.drawPixel(px, py);
      if (k % 2 == 0) u8g2.drawPixel(px + 1, py);
    }
  }
}


// ---- BOCEJO: olhos fecham, boca em "O" abre, lagrima, volta ao normal ----
void drawYawnFace(unsigned long now, unsigned long el) {
  float t = (float)el;
  int h, ey;
  if (t < 1000.0f) {
    float e = smooth(t / 1000.0f);
    h = 30 - (int)roundf(26.0f * e);
    ey = 40 - (int)roundf(12.0f * e);
  } else if (t < 3100.0f) {
    h = 4; ey = 28;
  } else {
    float e = smooth((t - 3100.0f) / 700.0f);
    h = 4 + (int)roundf(22.0f * e);
    ey = 28 + (int)roundf(12.0f * e);
  }
  eyePair(0, ey, eyeW, h, gap);
  if (t >= 1000.0f && t < 3300.0f) {
    float m = smooth((t - 1000.0f) / 900.0f);
    if (t > 2500.0f) m *= 1.0f - smooth((t - 2500.0f) / 700.0f);
    int mr = (int)roundf(10.0f * m);
    if (mr >= 3) {
      u8g2.drawDisc(64, 51, mr);
      u8g2.setDrawColor(0);
      u8g2.drawDisc(64, 51, mr - 2);
      u8g2.setDrawColor(1);
    }
  }
  if (t > 2400.0f && t < 4400.0f) {                  // lagrima
    int ty = 34 + (int)((t - 2400.0f) / 70.0f);
    if (ty < 62) {
      u8g2.drawDisc(98, ty, 2);
      u8g2.drawPixel(98, ty - 3);
    }
  }
}

// ---- TONTO: olhos em espiral, estrelas a rodar ----
void spiralEye(int sx, int sy, float rmax, float rot) {
  const float amax = 6.0f * 3.14159f;                // 3 voltas
  float k = rmax / amax;
  for (float a = 0.5f; a < amax; a += 0.08f) {
    float rr = a * k;
    int px = (int)roundf(sx + rr * cosf(a + rot));
    int py = (int)roundf(sy + rr * sinf(a + rot));
    u8g2.drawPixel(px, py);
    u8g2.drawPixel(px + 1, py);
    u8g2.drawPixel(px, py + 1);
    u8g2.drawPixel(px + 1, py + 1);
  }
}

void drawDizzyFace(unsigned long now, unsigned long el) {
  float e = smooth((float)el / 400.0f);
  int wob = (int)roundf(3.0f * sinf(now / 250.0f));
  float rot = now / 160.0f;
  spiralEye(40 + wob, 40, 14.0f * e, rot);
  spiralEye(88 + wob, 40, 14.0f * e, rot);
  for (int i = 0; i < 3; i++) {                      // estrelas a girar por cima
    float a = now / 300.0f + i * 2.094f;
    int sx = 64 + (int)roundf(38.0f * cosf(a));
    int sy = 9 + (int)roundf(5.0f * sinf(a));
    u8g2.drawPixel(sx, sy);
    for (int d = 1; d <= 2; d++) {
      u8g2.drawPixel(sx - d, sy); u8g2.drawPixel(sx + d, sy);
      u8g2.drawPixel(sx, sy - d); u8g2.drawPixel(sx, sy + d);
    }
  }
}

// ---- CHORAR: olhos a tremer, palpebras tristes, lagrimas a cair e poca ----
void drawCryFace(unsigned long now, unsigned long el) {
  int sh = (int)roundf(sinf(now / 45.0f));
  const int ey = 36, h = 26;
  eyePair(sh, ey, eyeW, h, gap);
  int lx = 64 + sh - gap / 2 - eyeW;
  int rx = 64 + sh + gap / 2;
  int top = ey - h / 2;
  u8g2.setDrawColor(0);                              // palpebras tristes
  u8g2.drawTriangle(lx - 1, top - 1, lx + 17, top - 1, lx - 1, top + 11);
  u8g2.drawTriangle(rx + eyeW, top - 1, rx + eyeW - 18, top - 1, rx + eyeW, top + 11);
  u8g2.setDrawColor(1);
  int by = ey + h / 2;
  for (int i = 0; i < 2; i++) {
    int px = (i == 0) ? lx + 5 : rx + eyeW - 5;
    for (int j = 0; j < 3; j++) {
      float p = (float)((now + j * 200UL + i * 100UL) % 600UL) / 600.0f;
      int yy = by - 1 + (int)roundf(p * (62 - by));
      u8g2.drawDisc(px, yy, 2);
      u8g2.drawPixel(px, yy - 3);
    }
  }
  int pw = 10 + (int)(el / 40UL);                    // poca a crescer
  if (pw > 110) pw = 110;
  u8g2.drawRBox(64 - pw / 2, 61, pw, 3, 1);
}

// ---- SURPRESA: olhos enormes com pupilas minusculas, boca aberta, a tremer ----
void drawSurpriseFace(unsigned long now, unsigned long el) {
  float sc = easeOutBack((float)el / 280.0f);          // "pop"
  int w = (int)roundf(40.0f * sc), h = (int)roundf(42.0f * sc);
  if (w < 6 || h < 6) return;
  int sh = (el > 350UL) ? (int)roundf(sinf(now / 40.0f)) : 0;
  eyePair(sh, 26, w, h, 8);
  int ps = 14 - (int)roundf(8.0f * smooth((float)el / 300.0f));   // pupilas encolhem de susto
  int pj = (el > 350UL) ? (int)roundf(sinf(now / 55.0f)) : 0;
  int lx = 64 + sh - 4 - w;
  int rx = 64 + sh + 4;
  u8g2.setDrawColor(0);
  u8g2.drawRBox(lx + w / 2 - ps / 2 + pj, 26 - ps / 2, ps, ps, ps / 2);
  u8g2.drawRBox(rx + w / 2 - ps / 2 + pj, 26 - ps / 2, ps, ps, ps / 2);
  u8g2.setDrawColor(1);
  if (el > 150UL) {                                    // boca aberta
    int mr = (int)roundf(7.0f * easeOutBack((float)(el - 150UL) / 250.0f));
    if (mr >= 3) {
      u8g2.drawDisc(64 + sh, 56, mr);
      u8g2.setDrawColor(0);
      u8g2.drawDisc(64 + sh, 56, mr - 2);
      u8g2.setDrawColor(1);
    }
  }
}

// ---- IDEIA: olhos arregalam, lampada acende com raios ----
void drawIdeaFace(unsigned long now, unsigned long el) {
  float e = smooth((float)el / 400.0f);
  int h = 26 + (int)roundf(6.0f * e);
  eyePair(0, 47, eyeW, h, gap);
  if (el > 500UL) {
    float bp = easeOutBack((float)(el - 500UL) / 300.0f);
    int r = (int)roundf(8.0f * bp);
    const int bx = 64, by = 13;
    if (r > 1) {
      bool lit = el > 800UL;
      u8g2.drawDisc(bx, by, r);
      u8g2.drawRBox(bx - 4, by + r - 1, 8, 6, 1);   // casquilho
      u8g2.setDrawColor(0);
      u8g2.drawLine(bx - 4, by + r + 1, bx + 3, by + r + 1);
      if (!lit) u8g2.drawDisc(bx, by, r - 2);
      else {                                         // filamento
        u8g2.drawLine(bx - 3, by + 3, bx - 3, by - 1);
        u8g2.drawLine(bx - 3, by - 1, bx - 1, by + 2);
        u8g2.drawLine(bx - 1, by + 2, bx + 1, by - 1);
        u8g2.drawLine(bx + 1, by - 1, bx + 3, by + 3);
      }
      u8g2.setDrawColor(1);
      if (lit && (el / 180UL) % 2 == 0) {            // raios
        for (int k = 0; k < 5; k++) {
          float a = 3.14159f + k * 0.7854f;
          int x0 = bx + (int)roundf(cosf(a) * (r + 3));
          int y0 = by + (int)roundf(sinf(a) * (r + 3));
          int x1 = bx + (int)roundf(cosf(a) * (r + 7));
          int y1 = by + (int)roundf(sinf(a) * (r + 7));
          u8g2.drawLine(x0, y0, x1, y1);
        }
      }
    }
  }
}

// ---- MUSICA: poe auscultadores (ou fones com fio) e danca ----
void drawNote(int x, int y) {
  u8g2.drawDisc(x, y, 2);
  u8g2.drawLine(x + 2, y, x + 2, y - 7);
  u8g2.drawLine(x + 2, y - 7, x + 5, y - 5);
}

void drawMusicFace(unsigned long now, unsigned long el) {
  float drop = (el < 900UL) ? (1.0f - easeOutBack((float)el / 900.0f)) : 0.0f;
  int dy0 = -(int)roundf(drop * 40.0f);
  int dxs = (int)roundf(drop * 24.0f);
  int ox = 0, bob = 0, h = eyeH;
  if (el > 1200UL) {
    float tb = (float)(el - 1200UL) / 500.0f;        // 1 batida = 500 ms
    float sn = sinf(tb * 3.14159f);
    ox = (int)roundf(5.0f * sn);
    bob = -(int)roundf(3.0f * fabsf(sn));
    h = eyeH - (int)roundf(6.0f * fabsf(sn));
  }
  eyePair(ox, 40 + bob, eyeW, h, gap);
  int hx = ox, hy = bob;
  if (musicVar == 0) {                               // auscultadores
    hy += dy0;
    for (float a = 0.0f; a <= 3.14159f; a += 0.04f) {
      int px = 64 + hx + (int)roundf(-50.0f * cosf(a));
      int py = 42 + hy - (int)roundf(36.0f * sinf(a));
      u8g2.drawBox(px, py, 2, 3);
    }
    u8g2.drawRBox(9 + hx, 34 + hy, 10, 22, 3);
    u8g2.drawRBox(109 + hx, 34 + hy, 10, 22, 3);
  } else {                                           // fones com fio
    for (int s = -1; s <= 1; s += 2) {
      int ex = 64 + s * 52 + hx + s * dxs;
      int ey = 44 + hy;
      u8g2.drawDisc(ex, ey, 3);
      u8g2.drawLine(ex, ey + 2, ex, ey + 5);
      for (float u = 0.0f; u <= 1.0f; u += 0.02f) {
        int wx = (int)roundf(ex + (64.0f - ex) * u * u);
        int wy = ey + 5 + (int)roundf((62.0f - ey - 5) * u) + (int)roundf(sinf(now / 200.0f + u * 4.0f));
        if (wy > 63) wy = 63;
        u8g2.drawPixel(wx, wy);
      }
    }
  }
  if (el > 1200UL) {
    for (int i = 0; i < 3; i++) {
      float p = (float)((el + i * 700UL) % 2100UL) / 2100.0f;
      int nx = (i % 2 == 0) ? 4 + (int)roundf(sinf(p * 6.0f) * 2.0f) : 120 + (int)roundf(sinf(p * 6.0f) * 2.0f);
      int ny = 52 - (int)roundf(p * 50.0f);
      if (p < 0.95f && ny > -2) drawNote(nx, ny);
    }
  }
}

// =====================================================================
//     TETRIS: o Cosmo mete os olhos la em cima e joga ate ganhar/perder
// =====================================================================
const int TET_W = 10, TET_H = 12;
const int TET_X0 = 44, TET_Y0 = 15;                  // canto do tabuleiro (celulas de 4 px)
const unsigned long TET_TICK = 55;

struct Tet {
  bool init;
  unsigned long base, lastEl, doneEl, tt;
  uint16_t rows[TET_H];
  int px, py, rot, kind, tx, trot, nextKind;
  bool active, over, won, willWin;
  int lines;
  uint16_t flashMask;
  int flashTicks;
};
Tet tet;

const int8_t TET_BASE[7][4][2] = {
  {{0,1},{1,1},{2,1},{3,1}},   // I
  {{1,0},{2,0},{1,1},{2,1}},   // O
  {{0,1},{1,1},{2,1},{1,0}},   // T
  {{1,0},{2,0},{0,1},{1,1}},   // S
  {{0,0},{1,0},{1,1},{2,1}},   // Z
  {{0,0},{0,1},{1,1},{2,1}},   // J
  {{2,0},{0,1},{1,1},{2,1}}    // L
};

int tetCells(int kind, int rot, int xs[4], int ys[4]) {   // devolve a largura
  int minx = 99, miny = 99, maxx = 0;
  for (int i = 0; i < 4; i++) {
    int x = TET_BASE[kind][i][0], y = TET_BASE[kind][i][1];
    for (int r = 0; r < (rot & 3); r++) { int nx = 3 - y; int ny = x; x = nx; y = ny; }
    xs[i] = x; ys[i] = y;
    if (x < minx) minx = x;
    if (y < miny) miny = y;
  }
  for (int i = 0; i < 4; i++) {
    xs[i] -= minx; ys[i] -= miny;
    if (xs[i] > maxx) maxx = xs[i];
  }
  return maxx + 1;
}

bool tetFits(int kind, int rot, int x, int y) {
  int xs[4], ys[4];
  tetCells(kind, rot, xs, ys);
  for (int i = 0; i < 4; i++) {
    int gx = x + xs[i], gy = y + ys[i];
    if (gx < 0 || gx >= TET_W || gy >= TET_H) return false;
    if (gy >= 0 && ((tet.rows[gy] >> gx) & 1)) return false;
  }
  return true;
}

float tetScore(int kind, int rot, int x) {
  if (!tetFits(kind, rot, x, 0)) return -1e9f;
  int xs[4], ys[4];
  tetCells(kind, rot, xs, ys);
  int y = 0;
  while (tetFits(kind, rot, x, y + 1)) y++;
  uint16_t t[TET_H], t2[TET_H];
  memcpy(t, tet.rows, sizeof(t));
  for (int i = 0; i < 4; i++) t[y + ys[i]] |= (uint16_t)(1 << (x + xs[i]));
  int full = 0, n = TET_H - 1;
  for (int r = TET_H - 1; r >= 0; r--) {
    if (t[r] == 0x3FF) full++; else t2[n--] = t[r];
  }
  while (n >= 0) t2[n--] = 0;
  int agg = 0, holes = 0, bump = 0, prev = -1;
  for (int c = 0; c < TET_W; c++) {
    int h = 0; bool seen = false;
    for (int r = 0; r < TET_H; r++) {
      if ((t2[r] >> c) & 1) { if (!seen) { seen = true; h = TET_H - r; } }
      else if (seen) holes++;
    }
    agg += h;
    if (prev >= 0) bump += abs(h - prev);
    prev = h;
  }
  return -0.51f * agg + 1.5f * full - 0.36f * holes - 0.18f * bump;
}

void tetChoose() {
  int xs[4], ys[4];
  int bestR = 0, bestX = 3;
  if (tet.willWin) {                                  // joga bem
    float best = -1e8f;
    for (int r = 0; r < 4; r++) {
      int w = tetCells(tet.kind, r, xs, ys);
      for (int x = 0; x + w <= TET_W; x++) {
        float sc = tetScore(tet.kind, r, x);
        if (sc > best) { best = sc; bestR = r; bestX = x; }
      }
    }
  } else {                                            // joga ao calhas
    bestR = random(4);
    int w = tetCells(tet.kind, bestR, xs, ys);
    bestX = random(TET_W - w + 1);
  }
  tet.trot = bestR; tet.tx = bestX;
}

void tetFinish(bool won) {
  tet.over = true; tet.won = won;
  tet.doneEl = tet.base + 700UL + tet.tt;
}

void tetSpawn() {
  tet.kind = tet.nextKind;
  tet.nextKind = random(7);
  tetChoose();
  tet.rot = tet.trot;
  int xs[4], ys[4];
  int w = tetCells(tet.kind, tet.rot, xs, ys);
  tet.px = constrain(3, 0, TET_W - w);
  tet.py = 0;
  if (!tetFits(tet.kind, tet.rot, tet.px, 0)) { tetFinish(false); return; }
  tet.active = true;
}

void tetTick() {
  tet.tt += TET_TICK;
  if (tet.tt > 30000UL) { tetFinish(false); return; }
  if (tet.flashTicks > 0) {
    if (--tet.flashTicks == 0) {
      uint16_t t2[TET_H];
      int n = TET_H - 1;
      for (int r = TET_H - 1; r >= 0; r--) if (!((tet.flashMask >> r) & 1)) t2[n--] = tet.rows[r];
      while (n >= 0) t2[n--] = 0;
      memcpy(tet.rows, t2, sizeof(t2));
      tet.flashMask = 0;
      if (tet.willWin && tet.lines >= 5) tetFinish(true);
    }
    return;
  }
  if (!tet.active) { tetSpawn(); return; }
  if (tet.px != tet.tx) {
    int nx = tet.px + (tet.tx > tet.px ? 1 : -1);
    if (tetFits(tet.kind, tet.rot, nx, tet.py)) { tet.px = nx; return; }   // primeiro alinha, depois cai
  }
  if (tetFits(tet.kind, tet.rot, tet.px, tet.py + 1)) { tet.py++; return; }
  int xs[4], ys[4];                                   // pousa
  tetCells(tet.kind, tet.rot, xs, ys);
  for (int i = 0; i < 4; i++) tet.rows[tet.py + ys[i]] |= (uint16_t)(1 << (tet.px + xs[i]));
  tet.active = false;
  uint16_t mask = 0; int cnt = 0;
  for (int r = 0; r < TET_H; r++) if (tet.rows[r] == 0x3FF) { mask |= (uint16_t)(1 << r); cnt++; }
  if (cnt) { tet.flashMask = mask; tet.flashTicks = 5; tet.lines += cnt; }
}

void tetInit(unsigned long el) {
  memset(&tet, 0, sizeof(tet));
  tet.init = true; tet.base = el; tet.lastEl = el;
  tet.willWin = random(100) < 55;
  tet.nextKind = random(7);
}

void tetSync(unsigned long el) {
  if (!tet.init || el < tet.lastEl || (tet.doneEl && el > tet.doneEl + 2600UL)) tetInit(el);
  tet.lastEl = el;
  unsigned long t = el - tet.base;
  if (t < 700UL) return;
  unsigned long target = t - 700UL;
  while (!tet.over && tet.tt + TET_TICK <= target) tetTick();
}

void drawTetrisFace(unsigned long now, unsigned long el) {
  tetSync(el);
  unsigned long t = el - tet.base;
  if (tet.over && el >= tet.doneEl) {                 // resultado
    drawNormalEyes(eyeH, 0);
    if (tet.won) drawKawaii(1.0f, 0); else drawSadExtras(now);
    return;
  }
  float p = smooth((float)t / 600.0f);                // olhos sobem para o topo
  int w  = 28 - (int)roundf(18.0f * p);
  int h  = 30 - (int)roundf(22.0f * p);
  int gp = 16 - (int)roundf(10.0f * p);
  int cyy = 40 - (int)roundf(34.0f * p);
  int ox = 0;
  if (t >= 700UL && tet.active) ox = ((tet.px - 3) * 5) / 4;   // segue a peca
  if (t > 700UL && (t % 2800UL) < 110UL) h = 2;
  eyePair(ox, cyy, w, h, gp);
  if (t < 600UL) return;
  u8g2.drawVLine(TET_X0 - 1, TET_Y0, TET_H * 4);
  u8g2.drawVLine(TET_X0 + TET_W * 4, TET_Y0, TET_H * 4);
  u8g2.drawHLine(TET_X0 - 1, TET_Y0 + TET_H * 4, TET_W * 4 + 2);
  for (int r = 0; r < TET_H; r++) {
    bool fl = (tet.flashMask >> r) & 1;
    if (fl && (tet.flashTicks % 2) == 1) continue;     // pisca
    for (int c = 0; c < TET_W; c++)
      if (fl || ((tet.rows[r] >> c) & 1))
        u8g2.drawBox(TET_X0 + c * 4, TET_Y0 + r * 4, 3, 3);
  }
  int xs[4], ys[4];
  if (tet.active) {
    tetCells(tet.kind, tet.rot, xs, ys);
    for (int i = 0; i < 4; i++)
      u8g2.drawBox(TET_X0 + (tet.px + xs[i]) * 4, TET_Y0 + (tet.py + ys[i]) * 4, 3, 3);
  }
  tetCells(tet.nextKind, 0, xs, ys);                   // proxima peca
  for (int i = 0; i < 4; i++) u8g2.drawBox(94 + xs[i] * 4, 24 + ys[i] * 4, 3, 3);
  for (int i = 0; i < 5; i++) {                        // 5 quadrados = objetivo
    if (i < tet.lines) u8g2.drawBox(14, 22 + i * 7, 5, 5);
    else u8g2.drawFrame(14, 22 + i * 7, 5, 5);
  }
}

// ---- CONFUSO: olhos de tamanhos diferentes com topo inclinado, a "balancar" ----
void drawConfusedFace(unsigned long now, unsigned long el) {
  float g = smooth((float)el / 300.0f);
  float sn = sinf(now / 500.0f);
  int ox = (int)roundf(4.0f * sinf(now / 900.0f));
  int hl = (int)roundf((20.0f + 2.0f * sn) * g);
  int hr = (int)roundf((34.0f - 2.0f * sn) * g);
  if (el > 300UL && (el % 3200UL) < 120UL) { hl = 2; hr = 2; }       // pisca
  if (hl < 2) hl = 2;
  if (hr < 2) hr = 2;
  const int wl = 28, wr = 30;
  int lx = 64 + ox - 7 - wl;
  int rx = 64 + ox + 7;
  int tl = 46 - hl / 2, tr = 40 - hr / 2;
  u8g2.drawRBox(lx, tl, wl, hl, min(eyeR, hl / 2));
  u8g2.drawRBox(rx, tr, wr, hr, min(eyeR, hr / 2));
  if (hl > 12) {                                       // topos inclinados (mais altos por fora)
    u8g2.setDrawColor(0);
    u8g2.drawTriangle(lx + wl, tl - 1, lx - 1, tl - 1, lx + wl, tl + 6);
    u8g2.drawTriangle(rx, tr - 1, rx + wr, tr - 1, rx, tr + 12);
    u8g2.setDrawColor(1);
  }
}

void drawExtraFace(int face, unsigned long now, unsigned long el) {
  switch (face) {
    case 6:  drawSleepFace(now, el); break;
    case 7:  drawThinkFace(now, el); break;
    case 8:  drawCuriousFace(now, el); break;
    case 9:  drawTetrisFace(now, el); break;
    case 10: drawYawnFace(now, el); break;
    case 11: drawDizzyFace(now, el); break;
    case 12: drawCryFace(now, el); break;
    case 13: drawSurpriseFace(now, el); break;
    case 14: drawMusicFace(now, el); break;
    case 15: drawIdeaFace(now, el); break;
    default: drawConfusedFace(now, el); break;
  }
}

// ---------- HEART EYES ----------
float heartEyeY() {
  if (state == PET_OUT) return HEART_Y_MID;
  if (petP < RISE_PART) {
    float t = petP / RISE_PART;
    return HEART_Y_BOTTOM + (HEART_Y_TOP - HEART_Y_BOTTOM) * easeOutCubic(t);
  }
  float t = (petP - RISE_PART) / (1.0f - RISE_PART);
  return HEART_Y_TOP + (HEART_Y_MID - HEART_Y_TOP) * easeOutBack(t);
}

float petSwayX(unsigned long now) {
  float t = (float)now;
  return swayAmt * (sinf(t / 520.0f) * SWAY_X_MAIN + sinf(t / 1310.0f + 1.0f) * SWAY_X_SLOW);
}

void drawHeartEyes(unsigned long now) {
  if (petP <= 0.0f) return;
  float t = (float)now;
  float pulse = 1.0f + 0.07f * sinf(t / 170.0f);
  float s = 2.6f * pulse;

  if (state == PET_OUT) {
    float u = 1.0f - petP;
    float f;
    if (u < OUT_GROW_PART) f = 1.0f + (OUT_GROW - 1.0f) * smooth(u / OUT_GROW_PART);
    else                   f = OUT_GROW * (1.0f - smooth((u - OUT_GROW_PART) / (1.0f - OUT_GROW_PART)));
    s *= f;
  }

  float yc   = heartEyeY();
  float sx   = petSwayX(now);
  float bob  = swayAmt * sinf(t / 260.0f) * SWAY_BOB;
  float tilt = swayAmt * sinf(t / 520.0f + 0.8f) * SWAY_TILT;

  int xl = 42 + (int)roundf(sx);
  int xr = 86 + (int)roundf(sx);
  int yl = (int)roundf(yc + bob + tilt);
  int yr = (int)roundf(yc + bob - tilt);

  u8g2.setDrawColor(0);
  drawHeart(xl, yl, s * 1.15f);
  drawHeart(xr, yr, s * 1.15f);
  u8g2.setDrawColor(1);
  drawHeart(xl, yl, s);
  drawHeart(xr, yr, s);

  int br = (int)roundf(4.0f * smooth((petP - 0.85f) / 0.15f));
  if (br >= 1) {
    int bx2 = (int)roundf(sx * 0.6f);
    int by2 = 49 + (int)roundf(bob);
    u8g2.drawDisc(20 + bx2, by2, br);
    u8g2.drawDisc(108 + bx2, by2, br);
  }
}

void spawnGhost(float y, unsigned long now) {
  for (int i = 0; i < MAX_GHOSTS; i++) {
    if (!ghosts[i].active) {
      ghosts[i].active = true;
      ghosts[i].y = y;
      ghosts[i].born = now;
      break;
    }
  }
}

void drawGhosts(unsigned long now) {
  for (int i = 0; i < MAX_GHOSTS; i++) {
    if (!ghosts[i].active) continue;
    unsigned long age = now - ghosts[i].born;
    if (age >= TRAIL_LIFE_MS) { ghosts[i].active = false; continue; }
    float k = 1.0f - (float)age / (float)TRAIL_LIFE_MS;
    float s = 2.6f * (0.25f + 0.65f * k);
    drawHeart(42, (int)roundf(ghosts[i].y), s);
    drawHeart(86, (int)roundf(ghosts[i].y), s);
  }
}

void spawnHeart(int yBase) {
  for (int i = 0; i < MAX_HEARTS; i++) {
    if (!hearts[i].active) {
      lastHeartX = 8.0f + fmodf(lastHeartX - 8.0f + 37.0f + random(0, 22), 112.0f);
      hearts[i].active = true;
      hearts[i].x      = lastHeartX;
      hearts[i].y      = yBase + random(0, 6);
      hearts[i].phase  = random(0, 628) / 100.0f;
      hearts[i].size   = random(6, 19) / 10.0f;
      hearts[i].speed  = random(18, 30) + hearts[i].size * 12.0f;
      hearts[i].period = random(240, 420);
      hearts[i].amp    = random(20, 45) / 10.0f;
      break;
    }
  }
}

void updateHearts(float dt) {
  for (int i = 0; i < MAX_HEARTS; i++) {
    if (!hearts[i].active) continue;
    hearts[i].y -= hearts[i].speed * dt;
    if (hearts[i].y < -6) hearts[i].active = false;
  }
}

void drawRisingHearts(unsigned long now) {
  float t = (float)now;
  for (int i = 0; i < MAX_HEARTS; i++) {
    if (!hearts[i].active) continue;
    RisingHeart &h = hearts[i];
    float sway = sinf(t / h.period + h.phase) * h.amp;
    float fade = constrain((h.y + 6.0f) / 26.0f, 0.0f, 1.0f);
    float grow = constrain((70.0f - h.y) / 10.0f, 0.0f, 1.0f);
    float beat = 1.0f + 0.08f * sinf(t / 140.0f + h.phase);
    float s = h.size * (0.3f + 0.7f * fade) * (0.4f + 0.6f * grow) * beat;
    int hx = (int)roundf(h.x + sway);
    int hy = (int)roundf(h.y);
    drawHeart(hx, hy, s);
    if (h.size >= 0.9f && fade > 0.4f) {
      for (int k = 1; k <= 2; k++) {
        if (k == 2 && fade < 0.6f) break;
        float lagSway = sinf((t - k * 80.0f) / h.period + h.phase) * h.amp;
        int tx = (int)roundf(h.x + lagSway);
        int ty = hy + (int)roundf(4.0f * s) + k * 4;
        if (ty >= 0 && ty < 64) u8g2.drawPixel(tx, ty);
      }
    }
  }
}

// ---------- WATER BOTTLE ----------
void waterbottle() { u8g2.drawBitmap(112, 0, 2, 16, waterIcon); }

// ---------- DRAW: COMER (FEED) ----------
void drawFeeding(unsigned long now) {
  unsigned long el = now - specialStart;
  drawNormalEyes(eyeH, 0);
  int mw = 24;
  int phase = (el / 190) % 2;
  if (phase == 0) {
    // boca aberta
    u8g2.setDrawColor(0);
    u8g2.drawBox(64 - mw / 2, 51, mw, 11);
    u8g2.setDrawColor(1);
    u8g2.drawRFrame(64 - mw / 2, 51, mw, 11, 3);
  } else {
    // boca fechada (mastiga)
    u8g2.drawBox(64 - mw / 2, 55, mw, 3);
  }
  // comida (quadradinho) a cair da boca de fora
  int fy = -8 + (int)(el / 10);
  if (fy < 49) {
    u8g2.drawBox(60, fy, 8, 8);
  } else {
    u8g2.drawDisc(58, 61, 1);
    u8g2.drawDisc(71, 62, 1);
  }
  // na segunda metade aparecem coracoes
  if (el > FEED_DUR * 0.55) {
    if (now >= nextHeartSpawn) { spawnHeart(63); nextHeartSpawn = now + HEART_SPAWN_MS; }
    drawRisingHearts(now);
  }
}

// ---------- DRAW: DANCA DA VITORIA + CONFETIS ----------
void drawConfeti(float dt) {
  for (int i = 0; i < MAX_CONFETI; i++) {
    confeti[i].x += confeti[i].vx * dt;
    confeti[i].y += confeti[i].vy * dt;
    if (confeti[i].y > 64) {
      confeti[i].y = random(-12, -2);
      confeti[i].x = random(0, 128);
      confeti[i].vy = random(22, 48);
    }
    u8g2.drawBox((int)confeti[i].x, (int)confeti[i].y, confeti[i].w, confeti[i].h);
  }
}

void drawVictory(unsigned long now) {
  unsigned long el = now - specialStart;
  float t = el / 160.0f;
  int dx = (int)roundf(sinf(t) * 16.0f);
  int dy = -(int)roundf(fabsf(sinf(t)) * 7.0f);
  // olhos a saltar
  int h = eyeH;
  int ox = (int)roundf(posX) + dx;
  int oy = (int)roundf(posY) + dy;
  int lx = 64 - gap / 2 - eyeW + ox;
  int rx = 64 + gap / 2 + ox;
  int y  = cy - h / 2 + oy;
  u8g2.drawRBox(lx, y, eyeW, h, eyeR);
  u8g2.drawRBox(rx, y, eyeW, h, eyeR);
  // boca aberta feliz
  u8g2.setDrawColor(0);
  u8g2.drawDisc(64 + dx, 46 + dy, 10, U8G2_DRAW_LOWER_LEFT | U8G2_DRAW_LOWER_RIGHT);
  u8g2.setDrawColor(1);
  drawConfeti(0.016f);
}

// ---------- DRAW: TRISTE (derrota) ----------
void drawDefeat(unsigned long now) {
  int saveMood = hitMood;
  hitMood = 1;
  drawMoodEyes(now, (now - specialStart) / 2);
  hitMood = saveMood;
  // "chuva" de fundo
  for (int i = 0; i < 8; i++) {
    int rx = (i * 37 + 13) % 128;
    int ry = ((now / 8 + i * 23) % 70) - 6;
    u8g2.drawLine(rx, ry, rx - 2, ry + 5);
  }
}

// =====================================================================
//                       HIT (PORRADA)
// =====================================================================
void drawStar(int x, int y) {
  u8g2.drawLine(x - 4, y, x + 4, y);
  u8g2.drawLine(x, y - 4, x, y + 4);
  u8g2.drawLine(x - 3, y - 3, x + 3, y + 3);
  u8g2.drawLine(x - 3, y + 3, x + 3, y - 3);
}

void drawMoodEyes(unsigned long now, unsigned long el) {
  int h  = 26;
  int ox = (hitMood == 0) ? (int)roundf(sinf(now / 35.0f)) : 0;
  int oy = (hitMood == 1) ? 4 : 0;
  int lx = 64 - gap / 2 - eyeW + ox;
  int rx = 64 + gap / 2 + ox;
  int y  = cy - h / 2 + oy;

  u8g2.drawRBox(lx, y, eyeW, h, eyeR);
  u8g2.drawRBox(rx, y, eyeW, h, eyeR);

  u8g2.setDrawColor(0);
  if (hitMood == 0) {
    u8g2.drawTriangle(lx - 1, y - 1, lx + eyeW, y - 1, lx + eyeW, y + 13);
    u8g2.drawTriangle(rx + eyeW, y - 1, rx - 1, y - 1, rx - 1, y + 13);
  } else {
    u8g2.drawTriangle(lx - 1, y - 1, lx + eyeW, y - 1, lx - 1, y + 13);
    u8g2.drawTriangle(rx - 1, y - 1, rx + eyeW, y - 1, rx + eyeW, y + 13);
  }
  u8g2.setDrawColor(1);

  if (hitMood == 1) {
    int t1 = (int)((el / 50) % 14);
    int t2 = (int)((el / 50 + 7) % 14);
    int y1 = y + h - 8 + t1;
    int y2 = y + h - 8 + t2;
    if (y1 < 63) u8g2.drawDisc(lx + 5, y1, 2);
    if (y2 < 63) u8g2.drawDisc(rx + eyeW - 5, y2, 2);
  }
}

void drawHit(unsigned long now) {
  unsigned long el = now - hitStart;
  if (el < HIT_OUCH_MS) {
    int sh = (int)roundf(sinf(el / 16.0f) * 3.0f);
    int ey = 32;
    int w = 8, h = 8;
    int lx = 36 + sh, rx = 92 + sh;
    thickLine(lx - w, ey - h, lx + w, ey);
    thickLine(lx + w, ey,     lx - w, ey + h);
    thickLine(rx + w, ey - h, rx - w, ey);
    thickLine(rx - w, ey,     rx + w, ey + h);
    int x0 = 50 + sh;
    for (int i = 0; i < 5; i++) {
      int ya = (i % 2 == 0) ? 52 : 48;
      int yb = (i % 2 == 0) ? 48 : 52;
      u8g2.drawLine(x0 + i * 5, ya, x0 + i * 5 + 5, yb);
    }
    if ((el / 80) % 2 == 0) { drawStar(14, 12); drawStar(114, 14); }
    else                    { drawStar(24, 8);  drawStar(104, 10); }
  } else {
    drawMoodEyes(now, el - HIT_OUCH_MS);
  }
}

// =====================================================================
//                              PONG (OLED)
// =====================================================================
void drawBoxR(int x, int y, int w, int h, int r) {
  if (w < 1 || h < 1) return;
  r = min(r, (w - 1) / 2);
  r = min(r, (h - 1) / 2);
  if (r < 1) u8g2.drawBox(x, y, w, h);
  else       u8g2.drawRBox(x, y, w, h, r);
}

void drawGameScene(unsigned long now) {
  float eh     = eyeH - 20.0f * gd;
  float bottom = 55.0f + 8.0f * gd;
  float yd     = bottom - eh;
  int ox = (int)roundf(posX * (1.0f - gd));
  int oy = (int)roundf(posY * (1.0f - gd));
  float lx0 = 64 - gap / 2 - eyeW + ox;
  float rx0 = 64 + gap / 2 + ox;
  float yd0 = yd + oy;

  drawBoxR(lerpI(lx0, 2, gm), lerpI(yd0, paddleL, gm), lerpI(eyeW, 3, gm), lerpI(eh, PAD_H, gm), lerpI(eyeR, 1, gm));
  drawBoxR(lerpI(rx0, 123, gm), lerpI(yd0, paddleR, gm), lerpI(eyeW, 3, gm), lerpI(eh, PAD_H, gm), lerpI(eyeR, 1, gm));

  if (gl > 0.01f) {
    int top = (int)roundf(60.0f * (1.0f - gl));
    for (int y = top; y < 64; y += 4) u8g2.drawVLine(64, y, 2);
  }

  if (state == G_PLAY) u8g2.drawDisc((int)roundf(bx), (int)roundf(by), 2);

  if (state == G_GOAL && ((now - gT0) / 120) % 2 == 0) {
    u8g2.setFont(u8g2_font_helvB14_tr);
    int w = u8g2.getStrWidth("GOLO!");
    u8g2.setDrawColor(0);
    u8g2.drawBox((128 - w) / 2 - 4, 22, w + 8, 22);
    u8g2.setDrawColor(1);
    u8g2.drawStr((128 - w) / 2, 40, "GOLO!");
  }
}

void setGameState(int s, unsigned long now) { state = s; gT0 = now; }

void startGame(unsigned long now) {
  blinking = false;
  targetX = 0; targetY = 0;
  gd = 0; gl = 0; gm = 0;
  paddleL = 25; paddleR = 25;
  setGameState(G_DESC, now);
}

void endGame(unsigned long now) {
  state = NORMAL;
  gd = 0; gl = 0; gm = 0;
  nextLook   = now + 800;
  nextBlink  = now + 2000;
  nextKawaii = now + random(KAWAII_MIN, KAWAII_MAX);
  nextGame   = now + random(GAME_MIN, GAME_MAX);
}

void serveBall() {
  bx = 64;
  by = random(16, 48);
  bvx = (random(2) ? 1.0f : -1.0f) * SERVE_SPEED;
  bvy = random(-40, 41);
  paddleL = 25; paddleR = 25;
  hits = 0;
  rallyTarget = random(3, 7);
  missL = false; missR = false;
  aimL = 0; aimR = 0;
}

void updatePlay(unsigned long now, float dt) {
  bx += bvx * dt;
  by += bvy * dt;
  if (by < 2)  { by = 2;  bvy =  fabsf(bvy); }
  if (by > 61) { by = 61; bvy = -fabsf(bvy); }

  float offL = missL ? ((by < 32) ? 16.0f : -16.0f) : aimL;
  float offR = missR ? ((by < 32) ? 16.0f : -16.0f) : aimR;
  float tl = (bvx < 0) ? (by + offL - PAD_H / 2.0f) : 25.0f;
  float tr = (bvx > 0) ? (by + offR - PAD_H / 2.0f) : 25.0f;
  float step = PADDLE_SPEED * dt;
  paddleL += constrain(tl - paddleL, -step, step);
  paddleR += constrain(tr - paddleR, -step, step);
  paddleL = constrain(paddleL, 0.0f, 64.0f - PAD_H);
  paddleR = constrain(paddleR, 0.0f, 64.0f - PAD_H);

  if (bvx < 0 && bx <= 6.0f && bx >= 1.0f && by >= paddleL - 2 && by <= paddleL + PAD_H + 2) {
    bx = 7;
    bvx = min(fabsf(bvx) * 1.05f, 120.0f);
    bvy += ((by - (paddleL + PAD_H / 2.0f)) / (PAD_H / 2.0f)) * 25.0f + random(-6, 7);
    bvy = constrain(bvy, -70.0f, 70.0f);
    hits++;
    missL = false;
    missR = (hits >= rallyTarget);
    aimR = random(-5, 6);
  }
  if (bvx > 0 && bx >= 122.0f && bx <= 127.0f && by >= paddleR - 2 && by <= paddleR + PAD_H + 2) {
    bx = 121;
    bvx = -min(fabsf(bvx) * 1.05f, 120.0f);
    bvy += ((by - (paddleR + PAD_H / 2.0f)) / (PAD_H / 2.0f)) * 25.0f + random(-6, 7);
    bvy = constrain(bvy, -70.0f, 70.0f);
    hits++;
    missR = false;
    missL = (hits >= rallyTarget);
    aimL = random(-5, 6);
  }

  if (bx < -2 || bx > 130) setGameState(G_GOAL, now);
}

void updateGame(unsigned long now, float dt) {
  unsigned dur = G_DUR[state - G_DESC];
  float p = 0;
  if (dur > 0) p = constrain((float)(now - gT0) / (float)dur, 0.0f, 1.0f);

  switch (state) {
    case G_DESC:   gd = smooth(p); gl = 0; gm = 0; if (p >= 1.0f) setGameState(G_LINE, now); break;
    case G_LINE:   gd = 1; gl = smooth(p); gm = 0; if (p >= 1.0f) setGameState(G_MORPH, now); break;
    case G_MORPH:  gd = 1; gl = 1; gm = smooth(p); if (p >= 1.0f) { serveBall(); setGameState(G_PLAY, now); } break;
    case G_PLAY:   updatePlay(now, dt); break;
    case G_GOAL:   if (p >= 1.0f) setGameState(G_UNMORPH, now); break;
    case G_UNMORPH: gm = 1.0f - smooth(p); if (p >= 1.0f) setGameState(G_UNLINE, now); break;
    case G_UNLINE: gm = 0; gl = 1.0f - smooth(p); if (p >= 1.0f) setGameState(G_ASC, now); break;
    case G_ASC:    gl = 0; gd = 1.0f - smooth(p); if (p >= 1.0f) endGame(now); break;
  }
}

// =====================================================================
//                         BLE / COMANDOS
// =====================================================================
void notifyBLE(const String& msg) {
  if (bleConnected && pTxChar != nullptr) {
    pTxChar->setValue(msg.c_str());
    pTxChar->notify();
  }
}

// Em vez de uma mensagem HELLO comprida (cortada aos 20 bytes), envia NAME, FACE e
// HUNGER, uma de cada vez, a partir do loop (nao dentro do callback do BLE).
uint8_t helloStep = 0;
unsigned long nextHelloAt = 0;
void sendHello() {
  helloStep = 1;
  nextHelloAt = millis() + 150;
}
void pumpHello(unsigned long now) {
  if (helloStep == 0 || now < nextHelloAt) return;
  char buf[24];
  if (helloStep == 1)      snprintf(buf, sizeof(buf), "NAME:%s", cosmoName.c_str());
  else if (helloStep == 2) snprintf(buf, sizeof(buf), "FACE:%d", (int)faceSel);
  else                     snprintf(buf, sizeof(buf), "HUNGER:%d", computeHunger());
  notifyBLE(buf);
  helloStep = (helloStep >= 3) ? 0 : helloStep + 1;
  nextHelloAt = now + 50;
}

void sendMood(int m) {
  if (m == lastMood) return;
  lastMood = m;
  char buf[16];
  snprintf(buf, sizeof(buf), "MOOD:%d", m);
  notifyBLE(buf);
}

void startFeeding(unsigned long now) {
  // guarda o momento da refeicao (persistente entre reinicios)
  lastFed = now;
  prefs.putUChar("hunger", 100);
  lastSavedHunger = 100;
  state = FEED;
  specialStart = now;
  kp = 0; petP = 0; swayAmt = 0;
  blinking = false;
  targetX = 0; targetY = 0;
  clearHeartsAndGhosts();
  nextHeartSpawn = now;
  sendMood(1);   // feliz
}

void startVictory(unsigned long now) {
  state = VICTORY;
  specialStart = now;
  initConfeti();
  sendMood(1);
}

void startDefeat(unsigned long now) {
  state = DEFEAT;
  specialStart = now;
  sendMood(2);   // triste
}

void endSpecial(unsigned long now) {
  state = NORMAL;
  nextLook   = now + 600;
  nextBlink  = now + 1500;
  nextKawaii = now + random(KAWAII_MIN, KAWAII_MAX);
  nextGame   = now + random(GAME_MIN, GAME_MAX);
  clearHeartsAndGhosts();
  lastMood = -1;   // força reenvio do humor
}

bool exprDone(unsigned long now) {
  unsigned long el = now - specialStart;
  int k = state - X_SLEEP;
  if (el >= EXPR_DUR[k]) return true;
  if (state == X_TETRIS && tet.over && el > tet.doneEl + 2600UL) return true;   // o jogo acabou
  return false;
}

void startExpr(int which, unsigned long now) {
  state = which;
  musicVar = random(2);
  specialStart = now;
  kp = 0; petP = 0; swayAmt = 0;
  blinking = false;
  targetX = 0; targetY = 0;
  clearHeartsAndGhosts();
}

class ServerCB : public BLEServerCallbacks {
  void onConnect(BLEServer* s) override {
    bleConnected = true;
    sendHello();
  }
  void onDisconnect(BLEServer* s) override {
    bleConnected = false;
    bleGameActive = false;
    BLEDevice::startAdvertising();
  }
};

class RxCB : public BLECharacteristicCallbacks {
  void onWrite(BLECharacteristic* c) override {
    String v = String(c->getValue().c_str());
    unsigned long now = millis();

    if (v.startsWith("NAME:")) {
      cosmoName = v.substring(5);
      if (cosmoName.length() > 14) cosmoName = cosmoName.substring(0, 14);   // "NAME:"+14 cabe nos 20 bytes do BLE
      prefs.putString("name", cosmoName);
      notifyBLE("NAME:" + cosmoName);
    }
    else if (v.startsWith("FACE:")) {
      uint8_t newFace = (uint8_t)constrain(v.substring(5).toInt(), 0, 16);
      if (newFace != faceSel) { faceEnterAt = now; musicVar = random(2); }   // recomeca a animacao de entrada
      faceSel = newFace;
      prefs.putUChar("face", faceSel);
      char buf[16];
      snprintf(buf, sizeof(buf), "FACE:%d", (int)faceSel);
      notifyBLE(buf);
    }
    else if (v == "FEED") {
      startFeeding(now);
    }
    else if (v == "START") {
      bleGameActive = true;
      bleBallY = 32;
      blePaddleY = 25;
      bleError = 0;
      nextErrorPick = now + 1500;
      notifyBLE("MOOD:0");
    }
    else if (v == "END") {
      bleGameActive = false;
    }
    else if (v.startsWith("BALL:")) {
      // BALL:y  (a raqueta do Cosmo so precisa da altura da bola)
      bleBallY = v.substring(5).toFloat();
    }
    else if (v.startsWith("END:")) {
      bleGameActive = false;
      if (v.charAt(4) == '1') startVictory(now);   // Cosmo ganhou
      else                    startDefeat(now);    // Cosmo perdeu
    }
    else if (v == "PING") {
      notifyBLE("PONG:ok");
    }
    else if (v == "GET") {
      sendHello();
    }
  }
};

void setupBLE() {
  BLEDevice::init("Cosmo");
  BLEServer* server = BLEDevice::createServer();
  server->setCallbacks(new ServerCB());
  BLEService* svc = server->createService(SERVICE_UUID);

  pTxChar = svc->createCharacteristic(CHAR_TX_UUID, BLECharacteristic::PROPERTY_NOTIFY);
  pTxChar->addDescriptor(new BLE2902());

  BLECharacteristic* rx = svc->createCharacteristic(CHAR_RX_UUID,
      BLECharacteristic::PROPERTY_WRITE | BLECharacteristic::PROPERTY_WRITE_NR);
  rx->setCallbacks(new RxCB());

  svc->start();
  BLEAdvertising* adv = BLEDevice::getAdvertising();
  adv->addServiceUUID(SERVICE_UUID);
  adv->setScanResponse(true);
  BLEDevice::startAdvertising();
}

// =====================================================================
//                         TOUCH / GESTOS
// =====================================================================
void clearHeartsAndGhosts() {
  for (int i = 0; i < MAX_HEARTS; i++) hearts[i].active = false;
  for (int i = 0; i < MAX_GHOSTS; i++) ghosts[i].active = false;
}

void startPet(unsigned long now) {
  state   = PET_IN;
  petP    = 0;
  swayAmt = 0;
  kp      = 0;
  blinking = false;
  targetX = 0; targetY = 0;
  tapCount = 0;
  clearHeartsAndGhosts();
  nextHeartSpawn = now;
  spawnHeart(56); spawnHeart(59); spawnHeart(61); spawnHeart(63);
  spawnHeart(64); spawnHeart(66); spawnHeart(68);
}

void startHit(unsigned long now) {
  state    = HIT;
  hitStart = now;
  hitMood  = random(2);
  kp = 0; petP = 0; swayAmt = 0;
  blinking = false;
  targetX = 0; targetY = 0;
  clearHeartsAndGhosts();
}

void onPress(unsigned long now) {
  if (isGameState(state)) endGame(now);
  if (isExprState(state)) endSpecial(now);   // um toque acorda / interrompe a expressao
  if (state == HIT) { hitStart = now; contactConsumed = true; return; }
  if (state == FEED || state == VICTORY || state == DEFEAT) { contactConsumed = true; return; }

  if (now - lastTapTime > TAP_WINDOW_MS) tapCount = 0;
  tapCount++;
  lastTapTime = now;

  if (tapCount >= HIT_TAPS) {
    tapCount = 0;
    contactConsumed = true;
    startHit(now);
    return;
  }
  if (state == NORMAL && !blinking) startBlink(now);
}

void updateTouch(unsigned long now) {
  bool raw = digitalRead(TOUCH_PIN);
  if (!armed) {
    if ((now >= bootIgnoreUntil && !raw) || now > 6000) armed = true;
    else return;
  }
  if (raw) lastRawHigh = now;
  bool active = raw || (contactActive && (now - lastRawHigh) < RELEASE_GRACE_MS);

  if (active && !contactActive) {
    contactActive = true;
    contactStart = now;
    contactConsumed = false;
    onPress(now);
  } else if (!active && contactActive) {
    contactActive = false;
    if (lastRawHigh - contactStart > TAP_MAX_MS) tapCount = 0;
  }

  bool canPet = (state == NORMAL || state == K_IN || state == K_HOLD || state == K_OUT);
  if (contactActive && !contactConsumed && canPet && (now - contactStart) >= PET_START_MS) {
    startPet(now);
  }
}

// =====================================================================
//                         SETUP / LOOP
// =====================================================================
void setup() {
  u8g2.begin();
  u8g2.setBusClock(800000);
  randomSeed(micros());
  unsigned long now = millis();

  pinMode(TOUCH_PIN, INPUT_PULLDOWN);

  // ----- carrega preferencias guardadas -----
  prefs.begin("cosmo", false);   // false = leitura E escrita (com true nada era guardado)
  cosmoName = prefs.getString("name", "Cosmo");
  faceSel   = prefs.getUChar("face", 0);
  if (faceSel > 16) faceSel = 0;
  faceEnterAt = now;
  // fome: o millis() nao sobrevive a reinicios, por isso guardamos o NIVEL (0-100)
  // e reconstruimos o "lastFed" a partir dele (desligado nao tem fome a passar)
  int savedHunger = constrain((int)prefs.getUChar("hunger", 100), 0, 100);
  lastSavedHunger = savedHunger;
  lastFed = now - (unsigned long)(100 - savedHunger) * 288000UL;

  setupBLE();

  lastFrame  = now;
  lastDrink  = now;
  nextLook   = now + 1000;
  nextBlink  = now + 3000;
  nextKawaii = now + random(KAWAII_MIN, KAWAII_MAX);
  nextGame   = now + random(GAME_MIN, GAME_MAX);
  bootIgnoreUntil = now + BOOT_IGNORE_MS;
  nextHungerSent = now + 2000;

  u8g2.clearBuffer();
  drawNormalEyes(eyeH, 0);
  u8g2.sendBuffer();
}

void loop() {
  unsigned long now = millis();
  float dt = (now - lastFrame) / 1000.0f;
  if (dt > 0.05f) dt = 0.05f;
  lastFrame = now;

  // ===== TOUCH =====
  updateTouch(now);

  // ===== WATER REMINDER =====
  if (now - lastDrink >= DRINKWATERREMINDER) thirsty = true;

  pumpHello(now);

  // ===== PONG DO TELEMOVEL: o Cosmo joga =====
  if (bleGameActive) {
    // de vez em quando "erra" propositadamente para o jogo ser justo
    if (now >= nextErrorPick) {
      if (random(100) < 30) bleError = random(-14, 15);
      else bleError = 0;
      nextErrorPick = now + random(900, 2200);
    }
    float target = bleBallY - PAD_H / 2.0f + bleError;
    float step = PADDLE_SPEED * 1.5f * dt;
    blePaddleY += constrain(target - blePaddleY, -step, step);
    blePaddleY = constrain(blePaddleY, 0.0f, 64.0f - PAD_H);
    if (now - lastPaddleSent > 60) {
      char buf[20];
      snprintf(buf, sizeof(buf), "CPADDLE:%d", (int)roundf(blePaddleY));
      notifyBLE(buf);
      lastPaddleSent = now;
    }
  }

  // ===== FOME / HUMOR =====
  int h = computeHunger();
  if (now >= nextHungerSent) {
    if (h != lastSentHunger) {
      char buf[20];
      snprintf(buf, sizeof(buf), "HUNGER:%d", h);
      notifyBLE(buf);
      lastSentHunger = h;
    }
    nextHungerSent = now + 5000;
  }
  // guarda na flash de 10 em 10% (poupa desgaste da memoria)
  if (abs(h - lastSavedHunger) >= 10) {
    prefs.putUChar("hunger", (uint8_t)h);
    lastSavedHunger = h;
  }
  if (state == NORMAL) {
    if (h < 20)      sendMood(2);        // faminto -> triste
    else if (h < 50) sendMood(5);        // 5 = "com fome" (so no telemovel)
    else             sendMood(0);
  }

  // ===== STATE MACHINE =====
  if (state == NORMAL) {
    // com cara fixa (FACE:1..5) desliga as expressoes aleatorias
    bool faceFixed = (faceSel != 0);
    if (!faceFixed && now >= nextGame && !blinking && !contactActive) {
      startGame(now);
    } else if (!faceFixed && now >= nextKawaii && !blinking) {
      int r = random(100);
      if (r < 40) { state = K_IN; targetX = 0; targetY = 0; }                        // kawaii (como antes)
      else startExpr(X_SLEEP + min(10, (r - 40) / 5), now);       // uma das 11 expressoes (dormir ... confuso)
    }
  } else if (state == K_IN) {
    kp += dt * 1000.0f / IN_MS;
    if (kp >= 1.0f) { kp = 1.0f; state = K_HOLD; holdUntil = now + random(HOLD_MIN, HOLD_MAX); }
  } else if (state == K_HOLD) {
    if (now >= holdUntil) state = K_OUT;
  } else if (state == K_OUT) {
    kp -= dt * 1000.0f / OUT_MS;
    if (kp <= 0.0f) {
      kp = 0.0f; state = NORMAL;
      nextKawaii = now + random(KAWAII_MIN, KAWAII_MAX);
      nextLook   = now + 800;
      nextBlink  = now + 2000;
    }
  } else if (state == PET_IN) {
    petP += dt * 1000.0f / PET_IN_MS;
    if (now >= nextHeartSpawn) { spawnHeart(63); nextHeartSpawn = now + HEART_SPAWN_MS; }
    if (petP >= 1.0f) { petP = 1.0f; state = PET_HOLD; nextHeartSpawn = now; }
  } else if (state == PET_HOLD) {
    if (now >= nextHeartSpawn) { spawnHeart(63); nextHeartSpawn = now + HEART_SPAWN_MS; }
    if (!contactActive) state = PET_OUT;
  } else if (state == PET_OUT) {
    petP -= dt * 1000.0f / PET_OUT_MS;
    if (petP <= 0.0f) {
      petP = 0.0f; state = NORMAL; swayAmt = 0;
      clearHeartsAndGhosts();
      nextLook   = now + 600;
      nextBlink  = now + 1500;
      nextKawaii = now + random(KAWAII_MIN, KAWAII_MAX);
    }
  } else if (state == HIT) {
    if (now - hitStart >= HIT_OUCH_MS + HIT_MOOD_MS) {
      state = NORMAL;
      nextLook   = now + 800;
      nextBlink  = now + 1500;
      nextKawaii = now + random(KAWAII_MIN, KAWAII_MAX);
    }
  } else if (state == FEED) {
    if (now - specialStart >= FEED_DUR) endSpecial(now);
  } else if (state == VICTORY) {
    if (now - specialStart >= VICTORY_DUR) endSpecial(now);
  } else if (state == DEFEAT) {
    if (now - specialStart >= DEFEAT_DUR) endSpecial(now);
  } else if (isExprState(state)) {
    if (exprDone(now)) endSpecial(now);
  } else if (isGameState(state)) {
    updateGame(now, dt);
  }

  // ===== NORMAL EYES BEHAVIOR =====
  if (state == NORMAL) {
    if (now >= nextLook) {
      if (random(100) < CENTER_CHANCE) { targetX = 0; targetY = 0; }
      else {
        int c;
        do { c = random(4); } while (c == lastCorner);
        lastCorner = c;
        targetX = cornerX[c];
        targetY = cornerY[c];
      }
      blinkedAtTarget = false;
      nextLook = now + random(LOOK_MIN, LOOK_MAX);
    }
    if (!blinkedAtTarget && fabsf(targetX - posX) < 1.0f && fabsf(targetY - posY) < 1.0f) {
      blinkedAtTarget = true;
      startBlink(now);
      nextBlink = now + random(BLINK_MIN, BLINK_MAX);
    }
    if (!blinking && now >= nextBlink) {
      startBlink(now);
      nextBlink = now + random(BLINK_MIN, BLINK_MAX);
    }
  }

  // ===== MOVE =====
  float k = 1.0f - expf(-dt * SPEED);
  posX += (targetX - posX) * k;
  posY += (targetY - posY) * k;
  float swayTarget = (state == PET_HOLD) ? 1.0f : 0.0f;
  swayAmt += (swayTarget - swayAmt) * (1.0f - expf(-dt * 5.0f));

  // ===== DRAW =====
  int bob = 0;
  if (state == K_HOLD) bob = (int)roundf(sinf(now / 120.0f));
  updateHearts(dt);
  if (state == PET_IN && now - lastGhost >= TRAIL_EVERY_MS) { spawnGhost(heartEyeY(), now); lastGhost = now; }

  u8g2.clearBuffer();
  if (isGameState(state)) {
    drawGameScene(now);
  } else if (state == HIT) {
    drawHit(now);
  } else if (state == FEED) {
    drawFeeding(now);
  } else if (state == VICTORY) {
    drawVictory(now);
  } else if (state == DEFEAT) {
    drawDefeat(now);
  } else if (isExprState(state)) {
    drawExtraFace(state - X_SLEEP + 6, now, now - specialStart);
  } else if (faceSel != 0 && state == NORMAL) {
    drawLockedFace(now);
    if (thirsty) waterbottle();
  } else {
    drawNormalEyes(currentHeight(now), bob);
    drawKawaii(easeOutBack((kp - 0.3f) / 0.7f), bob);
    drawRisingHearts(now);
    drawGhosts(now);
    drawHeartEyes(now);
    if (thirsty) waterbottle();
  }
  u8g2.sendBuffer();
}
