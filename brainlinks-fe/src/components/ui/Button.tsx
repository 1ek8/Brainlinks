import { ReactElement } from "react";

interface ButtonProps {
    variant: "primary" | "secondary";
    size: "sm"  | "md" | "lg";
    text: string;
    startIcon?: ReactElement; //Upgrade any to suitable types later
    endIcon?: ReactElement;
    onClick?: () => void;
    fullWidth?: boolean;
    loading?: boolean;
    loadingText?: string;
    type?: "button" | "submit" | "reset";
}

type Variants = "primary" | "secondary" 

// const variantStyles : {[key: Variants]: string} = {
const variantStyles : Record<Variants, string> = {
    "primary" : "bg-purple-600 text-white", 
    "secondary" : "bg-purple-100 text-purple-600"
}

const defaultStyles = "rounded-md inline-flex items-center justify-center hover:cursor-pointer disabled:cursor-progress disabled:opacity-70 transition-opacity"

const sizeStyles = { 
    "sm" : "py-1 px-2",
    "md" : "py-2 px-4",
    "lg" : "py-3 px-6"
}

const Spinner = () => (
    <svg
        className="mr-2 h-4 w-4 animate-spin"
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
    >
        <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" className="opacity-25" />
        <path d="M4 12a8 8 0 0 1 8-8" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
    </svg>
);

export const Button =(props: ButtonProps) => {
    return <button
        type={props.type ?? "button"}
        onClick={props.onClick}
        disabled={props.loading}
        aria-busy={props.loading}
        className = {` ${variantStyles[props.variant]} ${defaultStyles} ${sizeStyles[props.size]} ${props.fullWidth ? " w-full" : ""} ` }
    >
        {props.loading && <Spinner />}
        {!props.loading && props.startIcon && <div className="pr-2">{props.startIcon} </div>} 
        <div>{props.loading ? (props.loadingText ?? props.text) : props.text}</div> 
        {!props.loading && props.endIcon && <div className="pl-2">{props.endIcon} </div>}
    </button>
} 
