"use client";

// import { useRouter } from "next/navigation";

const Forbidden = () => {
  // const router = useRouter();
  return (
    <main className="h-screen w-full flex flex-col gap-2 justify-center items-center bg-white">
      <h1 className="text-9xl font-extrabold text-black ">
        403
      </h1>
      <div className="bg-[#006B64] text-white px-2 text-sm rounded rotate-12 absolute">
        Forbidden
      </div>
    </main>
  );
};

export default Forbidden;
