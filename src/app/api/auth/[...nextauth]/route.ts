import NextAuth, { User } from "next-auth";
import GoogleProvider from "next-auth/providers/google";
import { sql } from "@/lib/supabase";

export const authOptions = {
  providers: [
    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID as string,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET as string,
      authorization: {
        params: {
          scope: "openid email profile https://www.googleapis.com/auth/youtube.readonly",
        },
      },
    }),
  ],
  secret: process.env.NEXTAUTH_SECRET,
  callbacks: {
    async signIn({ user }: { user: User }) {
      if (user.email) {
        try {
          await sql`
            INSERT INTO users (email, name, image)
            VALUES (${user.email}, ${user.name}, ${user.image})
            ON CONFLICT (email)
            DO UPDATE SET name = EXCLUDED.name, image = EXCLUDED.image;
          `;
        } catch (error) {
          console.error("Neon DB Insert Error:", error);
          return false;
        }
      }
      return true;
    },
  },
};

const handler = NextAuth(authOptions);
export { handler as GET, handler as POST };