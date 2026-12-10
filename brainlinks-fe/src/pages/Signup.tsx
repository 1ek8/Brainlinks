import { FormEvent, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import axios from "axios";
import { BACKEND_URL } from "../config";
import { Button } from "../components/ui/Button";
import { AuthLayout } from "../components/auth/AuthLayout";
import { AuthField, PasswordField } from "../components/auth/AuthField";
import { clearSearchCache } from "../lib/searchCache";

interface SignupErrors {
    username?: string;
    password?: string;
    confirm?: string;
}

export function Signup() {
    const [username, setUsername] = useState("");
    const [password, setPassword] = useState("");
    const [confirm, setConfirm] = useState("");
    const [error, setError] = useState("");
    const [fieldErrors, setFieldErrors] = useState<SignupErrors>({});
    const [loading, setLoading] = useState(false);

    const navigate = useNavigate();

    async function signup(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setError("");

        const name = username.trim();
        const nextErrors: SignupErrors = {};
        if (name.length < 3) nextErrors.username = "Username must be at least 3 characters.";
        if (name.length > 20) nextErrors.username = "Username must be 20 characters or fewer.";
        if (password.length < 6) nextErrors.password = "Password must be at least 6 characters.";
        if (password !== confirm) nextErrors.confirm = "Passwords do not match.";

        setFieldErrors(nextErrors);
        if (Object.keys(nextErrors).length > 0) return;

        setLoading(true);
        try {
            await axios.post(BACKEND_URL + "/api/v1/signup", {
                username: name,
                password,
            });
            clearSearchCache();
            navigate("/signin", { state: { justSignedUp: true } });
        } catch (requestError) {
            const message = axios.isAxiosError(requestError)
                ? requestError.response?.data?.message
                : undefined;
            setError(message || "Signup failed. Please try again.");
        } finally {
            setLoading(false);
        }
    }

    return (
        <AuthLayout
            title="Create your brain"
            subtitle="One place for every note, video and tweet worth keeping."
            footer={
                <p className="text-center text-sm text-slate-500">
                    Already have an account?{" "}
                    <Link
                        to="/signin"
                        className="font-medium text-purple-600 transition hover:text-purple-700 hover:underline"
                    >
                        Sign in
                    </Link>
                </p>
            }
        >
            <form onSubmit={signup} className="space-y-4" noValidate>
                <AuthField
                    label="Username"
                    id="username"
                    value={username}
                    onChange={(event) => setUsername(event.target.value)}
                    placeholder="aniketsingh"
                    autoComplete="username"
                    autoFocus
                    spellCheck={false}
                    hint="3–20 characters. This is what you'll sign in with."
                    error={fieldErrors.username}
                />

                <PasswordField
                    label="Password"
                    id="password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder="At least 6 characters"
                    autoComplete="new-password"
                    error={fieldErrors.password}
                />

                <PasswordField
                    label="Confirm password"
                    id="confirm"
                    value={confirm}
                    onChange={(event) => setConfirm(event.target.value)}
                    placeholder="Repeat your password"
                    autoComplete="new-password"
                    error={fieldErrors.confirm}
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
                        text="Create account"
                        loadingText="Creating account…"
                        loading={loading}
                    />
                </div>
            </form>
        </AuthLayout>
    );
}
