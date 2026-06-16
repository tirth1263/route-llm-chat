import "./styles.css";

export const metadata = {
  title: "RouteLLM Chat",
  description:
    "A deployed AI chat app that routes prompts between GPT-4o-mini and Nebius Llama with RouteLLM MF routing."
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
