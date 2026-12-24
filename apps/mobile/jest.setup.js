jest.mock("@react-native-async-storage/async-storage", () => require("@react-native-async-storage/async-storage/jest/async-storage-mock"));
jest.mock("expo-secure-store", () => {
  const box = new Map();
  return { box, getItemAsync: async (k) => box.get(k) ?? null, deleteItemAsync: async (k) => void box.delete(k), setItemAsync: async (k, v) => { if (v.length > 2048) throw new Error("too big for the keychain"); box.set(k, v); } };
});
