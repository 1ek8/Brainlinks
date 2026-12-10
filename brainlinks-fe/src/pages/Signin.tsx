import { FormEvent, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import axios from "axios";
import { BACKEND_URL } from "../config";
import { Button } from "../components/ui/Button";
import { AuthLayout } from "../components/auth/AuthLayout";
import { AuthField, PasswordField } from "../components/auth/AuthField";
import { clearSearchCache } from "../lib/searchCache";

export function Signin() {
    const [username, setUsername] = useState("");
    const [password, setPassword] = useState("");
    const [error, setError] = useState("");
    const [fieldErrors, setFieldErrors] = useState<{ username?: string; password?: string }>({});
    const [loading, setLoading] = useState(false);

    const navigate = useNavigate();
    const location = useLocation();
    const justSignedUp = (location.state as { justSignedUp?: boolean } | null)?.justSignedUp;

    async function signin(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setError("");

        const nextErrors: { username?: string; password?: string } = {};
        if (!username.trim()) nextErrors.username = "Enter your username.";
        if (!password) nextErrors.password = "Enter your password.";
        setFieldErrors(nextErrors);
        if (Object.keys(nextErrors).length > 0) return;

        setLoading(true);
        try {
            const response = await axios.post(BACKEND_URL + "/api/v1/signin", {
                username: username.trim(),
                password,
            });
            localStorage.setItem("token", response.data.token);
            clearSearchCache();
            navigate("/dashboard");
        } catch (requestError) {
            const message = axios.isAxiosError(requestError)
                ? requestError.response?.data?.message
                : undefined;
            setError(message || "Signin failed. Please try again.");
        } finally {
            setLoading(false);
        }
    }

    return (
        <AuthLayout
            title="Welcome back"
            subtitle="Sign in to pick up where your brain left off."
            footer={
                <p className="text-center text-sm text-slate-500">
                    New to Brainlinks?{" "}
                    <Link
                        to="/signup"
                        className="font-medium text-purple-600 transition hover:text-purple-700 hover:underline"
                    >
                        Create an account
                    </Link>
                </p>
            }
        >
            {justSignedUp && (
                <div className="mb-5 rounded-lg border border-emerald-100 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-700">
                    Account created. Sign in to continue.
                </div>
            )}

            <form onSubmit={signin} className="space-y-4" noValidate>
                <AuthField
                    label="Username"
                    id="username"
                    value={username}
                    onChange={(event) => setUsername(event.target.value)}
                    placeholder="aniketsingh"
                    autoComplete="username"
                    autoFocus
                    spellCheck={false}
                    error={fieldErrors.username}
                />

                <PasswordField
                    label="Password"
                    id="password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder="Your password"
                    autoComplete="current-password"
                    error={fieldErrors.password}
                />

                {error && (
                    <div
                        role="alert"
                        className="rounded-lg border border-red-100 bg-red-50 px-3.5 py-2.5 text-xs text-red-600"
                    >
                        {error}
                    </div>
                )}

                <div className="pt-1">
                    <Button
                        type="submit"
                        size="lg"
                        fullWidth
                        variant="primary"
                        text="Sign in"
                        loadingText="Signing in…"
                        loading={loading}
                    />
                </div>
            </form>
        </AuthLayout>
    );
}
