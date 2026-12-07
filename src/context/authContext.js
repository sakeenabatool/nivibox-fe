import { createContext } from "react";

/**
 * Holds { user, status, bootError, login, register, logout, updateUser }.
 * `user` is the logged-in user from the API (never a token).
 */
export const AuthContext = createContext(null);
