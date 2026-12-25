import React from "react";
import ReactDOM from "react-dom/client";
import { ConfigProvider } from "antd";
import ptBR from "antd/locale/pt_BR";
import App from "./App";
import AuthGate from "./components/auth-gate";
import "./styles/globals.css";
import "./styles/design-system.css";
import "./styles/activity-heatmap.css";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <ConfigProvider
      locale={ptBR}
      theme={{
        token: {
          colorPrimary: "#c2410c",
          colorInfo: "#c2410c",
          borderRadius: 12,
          fontFamily: '"Inter", "DM Sans", sans-serif',
          controlHeight: 40,
        },
      }}
    >
      <AuthGate>{(signOut, displayName) => <App onSignOut={signOut} displayName={displayName} />}</AuthGate>
    </ConfigProvider>
  </React.StrictMode>,
);
