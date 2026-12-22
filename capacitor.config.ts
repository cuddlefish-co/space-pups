import type { CapacitorConfig } from "@capacitor/cli";

export default {
  appId: "com.cuddlefish.spacepups",
  appName: "Space Pups",
  webDir: "dist",
  backgroundColor: "#0a0a2e",
  ios: { contentInset: "never", scrollEnabled: false },
} satisfies CapacitorConfig;
