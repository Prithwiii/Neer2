{/*
import API_URL from "../config/api";
import { sessionFetch } from "./sessionFetch";

const INTERCOM_API = `${API_URL}/api/intercom`;

export const updateIntercomAccess = async ({
    email,
    intercomEnabled,
    intercomAccess,
}) => {
    const response = await sessionFetch(`${INTERCOM_API}/access`, {
        method: "PUT",
        headers: {
            "Content-Type": "application/json",
        },
        body: JSON.stringify({
            email,
            intercomEnabled,
            intercomAccess,
        }),
    });

    const data = await response.json();
    if (!response.ok) {
        throw new Error(data.message || "Failed to update intercom access");
    }
    return data;
};

export const getIntercomUser = async (email) => {
    const response = await sessionFetch(
        `${INTERCOM_API}/user?email=${encodeURIComponent(email)}`,
        {
            headers: {
            },
        }
    );

    const data = await response.json();

    if (!response.ok) {
        throw new Error(data.message || "Failed to find user");
    }

    return data;
};

export const startIntercomCall = async (residentEmail) => {
    const response = await sessionFetch(`${API_URL}/api/intercom/call`,
        {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
            },
            body: JSON.stringify({residentEmail}),
        },
    );

    const data = await response.json();

    if (!response.ok) {
        throw new Error(data.message || "Failed to start intercom call");
    }

    return data;
};
*/}