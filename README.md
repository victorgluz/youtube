# Movies Player

Interface web simples para assistir vídeos locais no navegador.

## Requisitos

- [Node.js](https://nodejs.org/) 16 ou superior

## Como usar

### 1. Instalar dependências (apenas na primeira vez)

```bash
cd /home/victor/movies
npm install
```

### 2. Adicionar vídeos

Coloque seus arquivos de vídeo na pasta `videos/`.

Formatos suportados: `.mp4`, `.webm`, `.mkv`, `.mov`, `.m4v`, `.avi`

### 3. Iniciar o servidor

```bash
npm start
```

### 4. Abrir no navegador

Acesse [http://localhost:8080](http://localhost:8080)

---

## Funcionalidades

- Listagem automática dos vídeos em `videos/`
- Busca por nome em tempo real
- Player com suporte a seek (avançar/retroceder) via HTTP Range Requests
- Tema escuro
- Responsivo para mobile
- Tecla `Esc` ou clique fora para fechar o player
