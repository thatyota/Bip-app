# Cosmo (app Android)

App retro para o teu Cosmo (ESP32-C3 + OLED). Fala com ele por Bluetooth: dás-lhe de comer, o nome, escolhes a cara e jogas Pong contra ele.

Tudo grátis: o GitHub compila o APK sozinho e tu descarregas pelo telemóvel.

---

## Parte 1 — Pôr no GitHub (uma vez)

1. Cria uma conta grátis em **github.com** (se ainda não tens).
2. Carrega no **+** (canto superior direito) → **New repository**.
   - Nome: `cosmo`
   - Escolhe **Public** (repositórios públicos têm compilações grátis)
   - Não marques nada em "Add a README"
   - **Create repository**
3. Na página nova, carrega em **uploading an existing file**.
4. Descompacta o `cosmo-app.zip` e **arrasta o CONTEÚDO da pasta** (não a pasta em si) para a página. Tem de ir tudo, incluindo a pasta escondida `.github`:
   - Mac: abre a pasta e carrega em `Cmd + Shift + .` para ver ficheiros escondidos.
   - Windows: no Explorador, **Ver → Mostrar → Itens ocultos**.
   - Espera que todos os ficheiros fiquem listados (são cerca de 80) e carrega em **Commit changes**.
5. Se a pasta `.github` não tiver subido: **Add file → Create new file**, escreve o nome `.github/workflows/build-apk.yml` (as barras criam as pastas) e cola lá o conteúdo do ficheiro com o mesmo nome do zip. **Commit changes**.

## Parte 2 — Esperar pela compilação

1. Abre o separador **Actions** do repositório. Se aparecer um botão verde de ativar, carrega nele.
2. Vais ver uma execução chamada **Compilar APK** a correr (círculo amarelo). A primeira demora uns 5 a 10 minutos.
3. Quando ficar com ✔ verde, o APK está pronto.
   - Ficou a vermelho ✘? Abre essa execução, copia o texto do erro e manda-o a quem te ajudou.

## Parte 3 — Instalar no telemóvel

1. Na página principal do repositório, à direita, carrega em **Releases** → **Cosmo v1.1** → **Cosmo.apk**.
2. **O link fixo (o que vais pôr no QR code)** é este, trocando `TEU-USER` pelo teu nome de utilizador do GitHub:

   `https://github.com/TEU-USER/cosmo/releases/latest/download/Cosmo.apk`

   Abre este link no Chrome do Android e o download começa logo.
3. Abre o ficheiro descarregado. O Android vai pedir para **permitir instalar apps desconhecidas** a partir do Chrome: aceita (só é preciso uma vez).
4. Se aparecer o aviso do Google Play Protect ("app não verificada"), carrega em **Mais detalhes → Instalar mesmo assim**. É normal: a app não está na Play Store.
5. Abre o **Cosmo**. Na primeira vez pede permissão de Bluetooth. Aceita.

## QR code

Pega no link da Parte 3 e cola-o num gerador de QR grátis (por exemplo qr-code-generator.com ou qrcode-monkey.com). Quem ler o QR descarrega o APK diretamente.

## Atualizar a app

Mudaste alguma coisa nos ficheiros? Edita-os no GitHub (ou carrega-os de novo) e faz **Commit**. O GitHub compila uma versão nova e o link da Parte 3 passa a dar sempre a mais recente. Instala por cima da antiga: os dados ficam.

---

## Bluetooth: se não encontrar o Cosmo

- Liga o Cosmo e confirma que está com o firmware novo (`firmware/cosmo_ble/cosmo_ble.ino`).
- Liga o Bluetooth do telemóvel.
- **Android 11 ou mais antigo:** o Android exige também a **Localização (GPS) ligada** para procurar dispositivos Bluetooth. Não é a app a seguir-te, é uma regra do Android.
- Se negaste a permissão sem querer: Definições → Apps → Cosmo → Permissões → ativa "Dispositivos próximos" (ou "Localização").

## Firmware

O ficheiro `firmware/cosmo_ble/cosmo_ble.ino` é o teu, com estas correções (carrega-o outra vez para o ESP32):

- A memória estava aberta só para leitura, por isso o **nome, a cara escolhida e a fome nunca ficavam guardados**. Corrigido.
- A fome agora guarda-se de 10 em 10% e sobrevive a reinícios (desligado, o Cosmo não tem fome).
- O nome tem no máximo 14 letras.
- A mensagem de arranque era cortada pelo Bluetooth (limite de 20 bytes). Passou a ir em três mensagens curtas.

## Notas

- O repositório é público: qualquer pessoa pode ver o código.
- O APK é assinado com uma chave que está no repositório, de propósito, para as atualizações instalarem por cima. Serve para uso pessoal; para a Play Store seria preciso outra chave.
- iPhone: esta app é só para Android.

## Comidas

O botão COMER abre um menu com 9 opções (água, hambúrguer, pão, pizza, lasanha, tiramisú, batatas, café e chocolate). Os desenhos estão em `src/assets/food/` e a lista em `src/foods.js`. Qualquer uma que escolhas mata a fome do Cosmo: ao Cosmo chega só o comando de comer, por isso o ecrã dele mastiga sempre da mesma maneira.

## Caras novas (FACE:6 a FACE:16)

| n | Cara | O que faz |
|---|------|-----------|
| 6 | DORMIR | olhos fechados em "_", Z grandes e pequenos a subir |
| 7 | PENSAR | sobrancelha levantada e nuvem de banda desenhada |
| 8 | CURIOSO | chapéu de detetive, monóculo com corrente, olha à volta |
| 9 | TETRIS | os olhos sobem para o topo e ele joga Tetris sozinho até ganhar (5 linhas) ou perder; no fim fica feliz ou triste |
| 10 | BOCEJO | olhos fecham, boca em "O", lágrima |
| 11 | TONTO | olhos em espiral e estrelas a rodar |
| 12 | CHORAR | olhos a tremer, lágrimas e poça no chão |
| 13 | SURPRESA | olhos enormes, sobrancelhas no alto e "!" a piscar |
| 14 | MUSICA | põe auscultadores ou fones com fio (à sorte) e dança |
| 15 | IDEIA | acende-se uma lâmpada com raios |
| 16 | CONFUSO | um olho pequeno e outro grande, com o topo inclinado, a balançar |

Todas aparecem também em modo **Aleatória**, de vez em quando, juntamente com a cara kawaii.
**Atenção:** é preciso carregar o `cosmo_ble.ino` novo no ESP32 para estas caras aparecerem no OLED.
