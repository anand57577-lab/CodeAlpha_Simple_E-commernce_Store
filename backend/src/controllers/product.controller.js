const prisma = require("../config/prisma");

// Get all active products
async function getAllProducts(req, res, next) {
  try {
    const {
      search,
      category,
      sort = "newest",
      minPrice,
      maxPrice,
      availability,
      page = "1",
      limit = "12",
    } = req.query;

    const pageNumber = Number(page);
    const limitNumber = Number(limit);

    if (
      !Number.isInteger(pageNumber) ||
      !Number.isInteger(limitNumber) ||
      pageNumber < 1 ||
      limitNumber < 1 ||
      limitNumber > 50
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid page or limit",
      });
    }

    const where = {
      isActive: true,
    };

    if (search) {
      where.OR = [
        { name: { contains: search, mode: "insensitive" } },
        { description: { contains: search, mode: "insensitive" } },
        { category: { contains: search, mode: "insensitive" } },
      ];
    }

    if (category) {
      const categories = category.split(",").map((item) => item.trim()).filter(Boolean);
      if (categories.length) {
        where.category = categories.length === 1 ? categories[0] : { in: categories };
      }
    }

    if (minPrice !== undefined || maxPrice !== undefined) {
      where.price = {};
      if (minPrice !== undefined && minPrice !== "") {
        const value = Number(minPrice);
        if (!Number.isFinite(value) || value < 0) {
          return res.status(400).json({ success: false, message: "Invalid minimum price" });
        }
        where.price.gte = value;
      }
      if (maxPrice !== undefined && maxPrice !== "") {
        const value = Number(maxPrice);
        if (!Number.isFinite(value) || value < 0) {
          return res.status(400).json({ success: false, message: "Invalid maximum price" });
        }
        where.price.lte = value;
      }
      if (where.price.gte !== undefined && where.price.lte !== undefined &&
          Number(where.price.gte) > Number(where.price.lte)) {
        return res.status(400).json({ success: false, message: "Minimum price cannot exceed maximum price" });
      }
    }

    if (availability === "in") {
      where.stock = { gt: 0 };
    } else if (availability === "out") {
      where.stock = { lte: 0 };
    }

    let orderBy = { createdAt: "desc" };

    if (sort === "recommended") {
      orderBy = { createdAt: "desc" };
    } else if (sort === "price-asc") {
      orderBy = { price: "asc" };
    } else if (sort === "price-desc") {
      orderBy = { price: "desc" };
    } else if (sort === "name-asc") {
      orderBy = { name: "asc" };
    } else if (sort === "newest") {
      orderBy = { createdAt: "desc" };
    }

    const [products, total] = await Promise.all([
      prisma.product.findMany({
        where,
        orderBy,
        skip: (pageNumber - 1) * limitNumber,
        take: limitNumber,
      }),

      prisma.product.count({ where }),
    ]);

    res.status(200).json({
      success: true,
      data: products,
      pagination: {
        page: pageNumber,
        limit: limitNumber,
        total,
        totalPages: Math.ceil(total / limitNumber),
      },
    });
  } catch (error) {
    next(error);
  }
}

// Get one product by ID
async function getProductById(req, res, next) {
  try {
    const { id } = req.params;

    const product = await prisma.product.findFirst({
      where: {
        id,
        isActive: true,
      },
    });

    if (!product) {
      return res.status(404).json({
        success: false,
        message: "Product not found",
      });
    }

    res.status(200).json({
      success: true,
      data: product,
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  getAllProducts,
  getProductById,
};