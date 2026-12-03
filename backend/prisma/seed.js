require("dotenv").config();

const { PrismaClient } = require("@prisma/client");

const prisma = new PrismaClient();

const products = [
  {
    name: "Wireless Headphones",
    description: "Comfortable wireless headphones with clear sound.",
    price: 1499.00,
    imageUrl: "/images/product-placeholder.svg",
    category: "Electronics",
    stock: 20,
  },
  {
    name: "Smart Watch",
    description: "A stylish smartwatch for everyday use.",
    price: 2499.00,
    imageUrl: "/images/product-placeholder.svg",
    category: "Electronics",
    stock: 15,
  },
  {
    name: "Travel Backpack",
    description: "A durable backpack suitable for travel and daily use.",
    price: 999.00,
    imageUrl: "/images/product-placeholder.svg",
    category: "Accessories",
    stock: 30,
  },
  {
    name: "Classic T-Shirt",
    description: "A comfortable cotton T-shirt for everyday wear.",
    price: 499.00,
    imageUrl: "/images/product-placeholder.svg",
    category: "Clothing",
    stock: 50,
  },
];

async function main() {
  for (const product of products) {
    const existing = await prisma.product.findFirst({
      where: { name: product.name, category: product.category },
      select: { id: true },
    });
    if (existing) continue;
    await prisma.product.create({
      data: product,
    });
  }

  console.log("Sample products added successfully");
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });