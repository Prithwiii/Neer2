import jwt from "jsonwebtoken";
import User, { USER_ROLES } from "../models/User.js";

const protect = async(req, res, next) => {
    
    let token;

    if(req.headers.authorization && 
        req.headers.authorization.startsWith("Bearer")){

            try{
                
                token = req.headers.authorization.split(" ")[1];
                const decode = jwt.verify(
                    token,
                    process.env.JWT_SECRET
                );

                req.user = await User.findById(decode.id).select("-password");

                if (!req.user) {
                    return res.status(401).json({
                        message: "User account not found",
                    });
                }

                if (!USER_ROLES.includes(req.user.role)) {
                    return res.status(403).json({
                        message: "This account has an invalid role",
                    });
                }

                next();
            }

            catch(error){

                return res.status(401).json({
                    message: "Token is invalid"
                });
            }
    }
    else{

        return res.status(401).json({
            message: "No token provided"
        });

    }

};

export default protect;