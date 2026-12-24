import { authenticateUser } from "../../services/auth/auth.service.js";

export async function login(req, res, next) {
    try {
        const { username, password } = req.body;

        // Validate input
        if (!username || !password) {
            return res.status(400).json({
                message: "Username and password are required"
            });
        }

        // Authenticate user
        const user = await authenticateUser(username, password);

        if (!user) {
            return res.status(401).json({
                message: "Invalid username or password"
            });
        }

       // Regenerate session ID after successful login
req.session.regenerate((error) => {
    if (error) {
        return next(error);
    }

    req.session.userId = user.id;

    // Save session before responding
    req.session.save((saveError) => {
        if (saveError) {
            return next(saveError);
        }

        return res.status(200).json({
            message: "Login successful",
            user
        });
    });
});

    } catch (error) {
        next(error);
    }
}