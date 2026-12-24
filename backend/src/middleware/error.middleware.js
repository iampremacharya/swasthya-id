export function errorHandler(error, req, res, next) {
    console.error("Server error:", error);

    return res.status(500).json({
        message: "Internal server error"
    });
}